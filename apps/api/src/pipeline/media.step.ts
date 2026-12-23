import { Injectable } from '@nestjs/common';
import { join } from 'node:path';
import { PrismaService } from '../prisma.module';
import { abs, projectDir } from '../common/paths';
import { hasAudio, probeDuration, run } from '../common/exec';

/** Timeline helpers: a strip of 20 thumbnails and a waveform picture. Not essential, so failures are ignored. */
@Injectable()
export class MediaStep {
  constructor(private db: PrismaService) {}

  async run(id: string) {
    const p = await this.db.project.findUnique({ where: { id } });
    if (!p?.videoPath) return;
    const src = abs(p.videoPath);
    const dir = projectDir(id);
    const duration = await probeDuration(src);

    if (duration > 0) {
      await run('ffmpeg', [
        '-y', '-skip_frame', 'nokey', '-i', src,
        '-vf', `fps=${(20 / duration).toFixed(6)},scale=-2:72,tile=20x1`,
        '-frames:v', '1', '-q:v', '5', join(dir, 'strip.jpg'),
      ]).catch(() => undefined);
    }
    if (await hasAudio(src)) {
      await run('ffmpeg', [
        '-y', '-i', src,
        '-filter_complex', 'aformat=channel_layouts=mono,showwavespic=s=2400x80:colors=0x2dd4bf',
        '-frames:v', '1', join(dir, 'wave.png'),
      ]).catch(() => undefined);
    }
    await this.db.project.update({ where: { id }, data: { duration, mediaReady: true } });
  }
}
