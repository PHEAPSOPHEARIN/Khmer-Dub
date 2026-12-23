import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma.module';
import { rename, rm } from 'node:fs/promises';
import { extname } from 'node:path';
import { PIPELINE_QUEUE } from '../pipeline/pipeline.processor';
import { STORAGE_DIR, projectDir } from '../common/paths';
import { join } from 'node:path';
import { toSrt } from '../common/srt';
import { cleanStyle } from '../common/style';
import { BulkLinesDto, CharacterDto, DubDto, NewLineDto, RenderDto, UpdateCharacterDto, UpdateLineDto, UpdateProjectDto } from './dto';

const BUSY = ['DOWNLOADING', 'TRANSCRIBING', 'TRANSLATING', 'DUBBING', 'RENDERING'];
const JOB_OPTS = { removeOnComplete: true, removeOnFail: 100, attempts: 1 };

@Injectable()
export class ProjectsService {
  constructor(private db: PrismaService, @InjectQueue(PIPELINE_QUEUE) private queue: Queue) {}

  list() {
    return this.db.project.findMany({ orderBy: { createdAt: 'desc' }, take: 50 });
  }

  async get(id: string) {
    const p = await this.db.project.findUnique({
      where: { id },
      include: { characters: { orderBy: { name: 'asc' } }, lines: { orderBy: { index: 'asc' } } },
    });
    if (!p) throw new NotFoundException('Project not found');
    return p;
  }

  status(id: string) {
    return this.db.project.findUnique({ where: { id }, select: { stage: true, progress: true, error: true } });
  }

  update(id: string, dto: UpdateProjectDto) {
    return this.db.project.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.db.project.delete({ where: { id } });
    await rm(join(STORAGE_DIR, id), { recursive: true, force: true });
    return { removed: true };
  }

  // ----- pipeline triggers -----
  private async assertIdle(id: string) {
    const p = await this.get(id);
    if (BUSY.includes(p.stage)) throw new ConflictException('A job is already running for this project');
    return p;
  }

  /** Download (if it is a link), extract audio, then transcribe. */
  async prepare(id: string) {
    await this.assertIdle(id);
    await this.queue.add('prepare', { projectId: id }, JOB_OPTS);
    return { queued: true };
  }

  async translate(id: string, onlyEmpty = false, ids?: string[]) {
    const p = await this.assertIdle(id);
    if (!p.lines.length) throw new ConflictException('No Chinese lines yet');
    await this.queue.add('translate', { projectId: id, onlyEmpty, ids }, JOB_OPTS);
    return { queued: true };
  }

  async dub(id: string, dto: DubDto = {}) {
    const p = await this.assertIdle(id);
    if (!p.lines.some((l) => l.km.trim())) throw new ConflictException('Translate first');
    await this.queue.add('dub', { projectId: id, dub: { mode: dto.mode ?? 'missing', ids: dto.ids } }, JOB_OPTS);
    return { queued: true };
  }

  async render(id: string, dto: RenderDto) {
    const p = await this.assertIdle(id);
    if (!p.videoPath) throw new ConflictException('No source video');
    await this.queue.add('render', { projectId: id, render: dto }, JOB_OPTS);
    return { queued: true };
  }

  async srt(id: string) {
    const p = await this.get(id);
    return toSrt(p.lines.map((l) => ({ start: l.start, end: l.end, text: l.km })));
  }

  // ----- characters -----
  addCharacter(projectId: string, dto: CharacterDto) {
    return this.db.character.create({ data: { ...dto, projectId } });
  }
  updateCharacter(id: string, dto: UpdateCharacterDto) {
    return this.db.character.update({ where: { id }, data: dto });
  }
  removeCharacter(id: string) {
    return this.db.character.delete({ where: { id } });
  }

  // ----- lines -----
  /** Changing text, speaker or speed makes the old voice clip stale, so it is dropped. */
  updateLine(id: string, dto: UpdateLineDto) {
    const stale = dto.km !== undefined || dto.characterId !== undefined || dto.speed !== undefined;
    return this.db.line.update({ where: { id }, data: { ...dto, ...(stale ? { ttsPath: null, ttsDur: null } : {}) } });
  }

  async addLine(projectId: string, dto: NewLineDto) {
    const line = await this.db.line.create({
      data: { projectId, index: 0, start: dto.start, end: dto.end ?? dto.start + 2, zh: dto.zh ?? '', km: dto.km ?? '' },
    });
    await this.reindex(projectId);
    return line;
  }

  async bulk(projectId: string, dto: BulkLinesDto) {
    const where = { projectId, id: { in: dto.ids } };
    if (dto.action === 'delete') {
      await this.db.line.deleteMany({ where });
      await this.reindex(projectId);
      return { deleted: dto.ids.length };
    }
    const data: Record<string, unknown> = { ttsPath: null, ttsDur: null };
    if (dto.characterId !== undefined) data.characterId = dto.characterId || null;
    if (dto.speed !== undefined) data.speed = dto.speed;
    await this.db.line.updateMany({ where, data });
    return { updated: dto.ids.length };
  }

  private async reindex(projectId: string) {
    const rows = await this.db.line.findMany({ where: { projectId }, orderBy: [{ start: 'asc' }, { index: 'asc' }], select: { id: true, index: true } });
    const changed = rows.map((r, i) => ({ id: r.id, i })).filter((r, i) => rows[i].index !== r.i);
    if (changed.length) await this.db.$transaction(changed.map((r) => this.db.line.update({ where: { id: r.id }, data: { index: r.i } })));
  }

  // ----- look of the exported video -----
  async updateStyle(id: string, body: unknown) {
    return this.db.project.update({ where: { id }, data: { style: cleanStyle(body) as object } });
  }

  async setLogo(id: string, file: Express.Multer.File) {
    const ext = extname(file.originalname).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      await rm(file.path, { force: true });
      throw new BadRequestException('Use a PNG, JPG or WebP image');
    }
    const name = `logo${ext}`;
    await rename(file.path, join(projectDir(id), name));
    return this.db.project.update({ where: { id }, data: { logoPath: `${id}/${name}` } });
  }

  async removeLogo(id: string) {
    const p = await this.get(id);
    if (p.logoPath) await rm(join(STORAGE_DIR, p.logoPath), { force: true });
    return this.db.project.update({ where: { id }, data: { logoPath: null } });
  }

  async buildMedia(id: string) {
    await this.queue.add('media', { projectId: id }, { ...JOB_OPTS, jobId: `media-${id}` });
    return { queued: true };
  }

  // ----- dub check -----
  async check(id: string) {
    const p = await this.get(id);
    const issues: { lineId: string; index: number; start: number; type: string; message: string }[] = [];
    p.lines.forEach((l, i) => {
      const add = (type: string, message: string) => issues.push({ lineId: l.id, index: i + 1, start: l.start, type, message });
      const next = p.lines[i + 1];
      if (l.end <= l.start) add('bad_time', 'The end time is not after the start time.');
      if (l.zh.trim() && !l.km.trim()) add('no_khmer', 'Not translated to Khmer yet.');
      if (l.km.trim() && !l.ttsPath) add('no_voice', 'No voice yet.');
      if (l.ttsDur && l.ttsPath) {
        const slot = next ? next.start - l.start : l.end - l.start + 1;
        if (l.ttsDur > slot + 0.25) add('too_long', `Voice is ${l.ttsDur.toFixed(1)} s but only ${Math.max(0, slot).toFixed(1)} s is free. Shorten the Khmer or raise the speed.`);
      }
      if (next && l.end > next.start + 0.1 && l.end > l.start) add('overlap', 'Overlaps the next line.');
    });
    return { total: p.lines.length, issues };
  }
}
