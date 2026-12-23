import { Injectable } from '@nestjs/common';
import { join } from 'node:path';
import { PrismaService } from '../prisma.module';
import { StatusService } from '../common/status.service';
import { abs, projectDir } from '../common/paths';
import { run } from '../common/exec';

/** Link -> source.mp4 (yt-dlp, skipped for uploads) -> audio.mp3 (ffmpeg) */
@Injectable()
export class DownloadStep {
  constructor(private db: PrismaService, private status: StatusService) {}

  async run(id: string, opts: { needAudio?: boolean } = {}) {
    const needAudio = opts.needAudio ?? true;
    const project = await this.db.project.findUniqueOrThrow({ where: { id } });
    const dir = projectDir(id);
    let title = project.title;
    let videoPath = project.videoPath;

    if (!videoPath) {
      if (!project.sourceUrl) throw new Error('This project has no video file and no link');
      await this.status.set(id, 'DOWNLOADING', 0);
      const cookies = process.env.YTDLP_COOKIES ? ['--cookies', process.env.YTDLP_COOKIES] : [];
      const meta = JSON.parse(await run('yt-dlp', ['--dump-single-json', '--no-playlist', ...cookies, project.sourceUrl]));
      title = String(meta.title ?? 'Untitled').slice(0, 200);

      let last = -10;
      await run(
        'yt-dlp',
        [
          '-f', 'bv*[height<=720]+ba/b[height<=720]/b',
          '--merge-output-format', 'mp4',
          '--no-playlist', '--newline',
          ...cookies,
          '-o', join(dir, 'source.%(ext)s'),
          project.sourceUrl,
        ],
        {
          onLine: (line) => {
            const m = line.match(/\[download\]\s+([\d.]+)%/);
            if (!m) return;
            const pct = Math.floor(Number(m[1]) * 0.85); // leave 15% for audio extraction
            if (pct - last >= 3) {
              last = pct;
              this.status.set(id, 'DOWNLOADING', Math.max(1, pct)).catch(() => undefined);
            }
          },
        },
      );
      videoPath = `${id}/source.mp4`;
    }

    let audioPath = project.audioPath;
    if (needAudio && !audioPath) {
      // 16 kHz mono mp3 keeps the file under Whisper's 25 MB upload limit for ~50 min of audio.
      await run('ffmpeg', ['-y', '-i', abs(videoPath), '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', join(dir, 'audio.mp3')]);
      audioPath = `${id}/audio.mp3`;
    }

    await this.db.project.update({ where: { id }, data: { title, videoPath, audioPath } });
  }
}
