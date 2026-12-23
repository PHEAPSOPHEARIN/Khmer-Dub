import { Injectable } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { PrismaService } from '../prisma.module';
import { StatusService } from '../common/status.service';
import { abs } from '../common/paths';
import { parseSrt } from '../common/srt';

/** Uses a Khmer .srt that came with the video instead of transcribing and translating. */
@Injectable()
export class SrtImportStep {
  constructor(private db: PrismaService, private status: StatusService) {}

  async run(id: string) {
    const p = await this.db.project.findUniqueOrThrow({ where: { id } });
    if (!p.khmerSrtPath) throw new Error('No Khmer .srt attached');
    const cues = parseSrt(await readFile(abs(p.khmerSrtPath), 'utf8'));
    if (!cues.length) throw new Error('The .srt file has no subtitle lines');
    await this.db.$transaction([
      this.db.line.deleteMany({ where: { projectId: id } }),
      this.db.line.createMany({ data: cues.map((c, i) => ({ projectId: id, index: i, start: c.start, end: c.end, zh: '', km: c.text })) }),
    ]);
    await this.status.set(id, 'TRANSLATED', 100);
  }
}
