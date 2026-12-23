import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaService } from '../prisma.module';
import { run } from '../common/exec';
import { downloadDir, DOWNLOADS_QUEUE } from './downloads.service';

/** Link -> video.mp4 + video.jpg (yt-dlp), one at a time. */
@Processor(DOWNLOADS_QUEUE)
export class DownloadsProcessor extends WorkerHost {
  constructor(private db: PrismaService) {
    super();
  }

  async process(job: Job<{ id: string }>) {
    const { id } = job.data;
    const row = await this.db.download.findUnique({ where: { id } });
    if (!row || row.status !== 'WAITING') return; // removed or already handled

    try {
      await this.fetch(id, row.url);
    } catch (e) {
      const message = (e as Error).message;
      const error = (message.match(/ERROR:.*$/m)?.[0] ?? message).slice(0, 500);
      await this.db.download.updateMany({ where: { id }, data: { status: 'FAILED', progress: 0, error } });
    }
  }

  private async fetch(id: string, url: string) {
    const dir = downloadDir(id);
    mkdirSync(dir, { recursive: true });
    await this.db.download.update({ where: { id }, data: { status: 'DOWNLOADING', progress: 1 } });

    const cookies = process.env.YTDLP_COOKIES ? ['--cookies', process.env.YTDLP_COOKIES] : [];
    const meta = JSON.parse(await run('yt-dlp', ['--dump-single-json', '--flat-playlist', '--no-playlist', ...cookies, url]));
    if (meta._type === 'playlist') throw new Error('This link is a list of videos. Paste the link of one video.');
    await this.db.download.update({ where: { id }, data: { title: String(meta.title ?? 'Untitled').slice(0, 200) } });

    let last = 1;
    await run(
      'yt-dlp',
      [
        // Best quality up to 1080p, preferring codecs that browsers and phones play.
        '-f', 'bv*+ba/b', '-S', 'res:1080,vcodec:h264,acodec:aac',
        '--merge-output-format', 'mp4', '--remux-video', 'mp4',
        '--write-thumbnail', '--convert-thumbnails', 'jpg',
        '--no-playlist', '--newline',
        ...cookies,
        '-o', join(dir, 'video.%(ext)s'),
        url,
      ],
      {
        onLine: (line) => {
          const m = line.match(/\[download\]\s+([\d.]+)%/);
          if (!m) return;
          const pct = Math.min(99, Math.floor(Number(m[1])));
          if (pct - last >= 3) {
            last = pct;
            this.db.download.updateMany({ where: { id, status: 'DOWNLOADING' }, data: { progress: pct } }).catch(() => undefined);
          }
        },
      },
    );
    if (!existsSync(join(dir, 'video.mp4'))) throw new Error('No video was found at this link');

    await this.db.download.update({
      where: { id },
      data: {
        status: 'DONE',
        progress: 100,
        filePath: `_downloads/${id}/video.mp4`,
        thumbPath: existsSync(join(dir, 'video.jpg')) ? `_downloads/${id}/video.jpg` : null,
      },
    });
  }
}
