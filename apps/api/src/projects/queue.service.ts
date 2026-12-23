import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { copyFile, rename, rm, unlink } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { PrismaService } from '../prisma.module';
import { BATCH_QUEUE } from '../pipeline/pipeline.processor';
import { LogService } from '../common/log.service';
import { SettingsService } from '../common/settings.service';
import { STORAGE_DIR, projectDir } from '../common/paths';

const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.flv', '.ts']);
const base = (name: string) => name.slice(0, name.length - extname(name).length);
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

@Injectable()
export class QueueService {
  constructor(
    private db: PrismaService,
    private settings: SettingsService,
    private log: LogService,
    @InjectQueue(BATCH_QUEUE) private batch: Queue,
  ) {}

  private ordered = [{ queueOrder: 'asc' as const }, { createdAt: 'asc' as const }];

  async list() {
    const items = await this.db.project.findMany({
      orderBy: this.ordered,
      select: { id: true, title: true, sourceUrl: true, stage: true, progress: true, error: true, queueStatus: true, outputPath: true },
    });
    const count = (s: string) => items.filter((i) => i.queueStatus === s).length;
    return {
      items,
      settings: await this.settings.get(),
      counts: { total: items.length, done: count('DONE') + count('SKIPPED'), waiting: count('WAITING'), failed: count('FAILED') },
    };
  }

  private async nextOrder() {
    const last = await this.db.project.aggregate({ _max: { queueOrder: true } });
    return (last._max.queueOrder ?? 0) + 1;
  }

  async addLinks(urls: string[], context = '') {
    let order = await this.nextOrder();
    for (const url of urls) {
      await this.db.project.create({ data: { sourceUrl: url, title: url.slice(0, 120), context, queueOrder: order++ } });
    }
    await this.log.add(`Added ${urls.length} link(s) to the queue`);
    return { added: urls.length };
  }

  /** Videos (and optional Khmer .srt files with the same name) uploaded from the browser or a folder. */
  async addUploads(files: Express.Multer.File[]) {
    // Browsers send UTF-8 names that multer reads as latin1; fix so Chinese names survive.
    const named = files.map((f) => ({ f, name: Buffer.from(f.originalname, 'latin1').toString('utf8').split(/[\\/]/).pop() ?? f.originalname }));
    const videos = named.filter((x) => VIDEO_EXT.has(extname(x.name).toLowerCase())).sort((a, b) => natural(a.name, b.name));
    const srts = named.filter((x) => extname(x.name).toLowerCase() === '.srt');
    if (!videos.length) {
      await Promise.all(files.map((f) => unlink(f.path).catch(() => undefined)));
      throw new BadRequestException('No video files found in the upload');
    }

    let order = await this.nextOrder();
    const usedSrt = new Set<string>();
    for (const v of videos) {
      const title = base(v.name);
      const project = await this.db.project.create({ data: { title, queueOrder: order++ } });
      const dir = projectDir(project.id);
      const ext = extname(v.name).toLowerCase();
      await rename(v.f.path, join(dir, `source${ext}`));

      const srt = srts.find((s) => base(s.name).replace(/\.(km|khmer)$/i, '') === title);
      let khmerSrtPath: string | null = null;
      if (srt) {
        await rename(srt.f.path, join(dir, 'subs.km.srt'));
        usedSrt.add(srt.f.path);
        khmerSrtPath = `${project.id}/subs.km.srt`;
      }
      await this.db.project.update({ where: { id: project.id }, data: { videoPath: `${project.id}/source${ext}`, khmerSrtPath } });
    }
    await Promise.all(srts.filter((s) => !usedSrt.has(s.f.path)).map((s) => unlink(s.f.path).catch(() => undefined)));
    await this.log.add(`Added ${videos.length} video(s) to the queue`);
    return { added: videos.length };
  }

  /** Copies subtitle look, logo and cover of one video to every other video in the queue. */
  async applyStyle(fromId: string) {
    const src = await this.db.project.findUniqueOrThrow({ where: { id: fromId } });
    const others = await this.db.project.findMany({ where: { id: { not: fromId }, queueStatus: { not: 'WORKING' } }, select: { id: true } });
    for (const o of others) {
      let logoPath: string | null = null;
      if (src.logoPath) {
        const name = src.logoPath.split('/').pop()!;
        await copyFile(join(STORAGE_DIR, src.logoPath), join(projectDir(o.id), name));
        logoPath = `${o.id}/${name}`;
      }
      await this.db.project.update({ where: { id: o.id }, data: { style: src.style as object, logoPath } });
    }
    await this.log.add(`Applied the look of "${src.title}" to ${others.length} video(s)`);
    return { applied: others.length };
  }

  async move(id: string, direction: 'up' | 'down') {
    const rows = await this.db.project.findMany({ orderBy: this.ordered, select: { id: true } });
    const i = rows.findIndex((r) => r.id === id);
    const j = direction === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= rows.length) return { moved: false };
    [rows[i], rows[j]] = [rows[j], rows[i]];
    await this.db.$transaction(rows.map((r, idx) => this.db.project.update({ where: { id: r.id }, data: { queueOrder: idx + 1 } })));
    return { moved: true };
  }

  async remove(ids?: string[]) {
    const rows = await this.db.project.findMany({
      where: { queueStatus: { not: 'WORKING' }, ...(ids ? { id: { in: ids } } : {}) },
      select: { id: true },
    });
    await this.db.project.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
    await Promise.all(rows.map((r) => rm(join(STORAGE_DIR, r.id), { recursive: true, force: true })));
    return { removed: rows.length };
  }

  /** Failed items (or the chosen ones) go back to waiting. */
  async retry(ids?: string[]) {
    const r = await this.db.project.updateMany({
      where: { queueStatus: ids?.length ? { not: 'WORKING' } : 'FAILED', ...(ids?.length ? { id: { in: ids } } : {}) },
      data: { queueStatus: 'WAITING', error: null, stage: 'CREATED', progress: 0 },
    });
    return { retried: r.count };
  }

  async start() {
    const s = await this.settings.get();
    if (s.batchRunning) throw new ConflictException('Auto-dub is already running');
    if (!(await this.db.project.count({ where: { queueStatus: 'WAITING' } }))) throw new ConflictException('Nothing is waiting in the queue');
    await this.settings.update({ batchRunning: true });
    await this.batch.add('run', {}, { removeOnComplete: true, removeOnFail: 20, attempts: 1 });
    return { started: true };
  }

  /** The current video finishes, then the queue stops. */
  async stop() {
    await this.settings.update({ batchRunning: false });
    return { stopping: true };
  }
}
