import { Injectable } from '@nestjs/common';
import { writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { PrismaService } from '../prisma.module';
import { StatusService } from '../common/status.service';
import { abs, projectDir } from '../common/paths';
import { hasAudio, probeDuration, probeSize, run } from '../common/exec';
import { toSrt } from '../common/srt';
import { assColor, cleanStyle } from '../common/style';

export interface RenderOptions {
  burnSubtitles?: boolean;
  /** 0..1, volume of the original audio under the Khmer dub */
  originalVolume?: number;
  /** 0..1.5, volume of the Khmer voice track */
  khmerVolume?: number;
}

/** source video + dub.mp3 + Khmer subtitles + subtitle cover + logo -> output.mp4 */
@Injectable()
export class RenderStep {
  constructor(private db: PrismaService, private status: StatusService) {}

  async run(id: string, opts: RenderOptions = {}) {
    const project = await this.db.project.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { index: 'asc' } } } });
    if (!project.videoPath) throw new Error('No source video');
    const dir = projectDir(id);
    const volume = opts.originalVolume ?? 0.12;
    const khmerVolume = opts.khmerVolume ?? 1;
    const style = cleanStyle(project.style);
    await this.status.set(id, 'RENDERING', 0);

    await writeFile(join(dir, 'subs.srt'), toSrt(project.lines.map((l) => ({ start: l.start, end: l.end, text: l.km }))));

    const sourceAbs = abs(project.videoPath);
    const total = await probeDuration(sourceAbs);
    const { width: W, height: H } = await probeSize(sourceAbs);
    const sourceHasAudio = await hasAudio(sourceAbs);
    const args = ['-y', '-i', basename(project.videoPath)]; // runs inside the project folder
    const graph: string[] = [];

    // ----- audio -----
    let audioMap: string[] = ['-map', '0:a?'];
    if (project.dubPath) {
      args.push('-i', 'dub.mp3');
      graph.push(
        sourceHasAudio
          ? `[0:a]volume=${volume}[bg];[1:a]volume=${khmerVolume}[kh];[bg][kh]amix=inputs=2:duration=first:normalize=0[a]`
          : `[1:a]volume=${khmerVolume}[a]`,
      );
      audioMap = ['-map', '[a]'];
    }

    // ----- video: cover -> subtitles -> logo -----
    let cur = '[0:v]';
    let n = 0;
    const next = () => `[v${++n}]`;
    const px = (f: number, of: number) => Math.round(f * of);

    if (style.cover.enabled) {
      const cw = Math.max(2, px(style.cover.w, W)), ch = Math.max(2, px(style.cover.h, H));
      const cx = Math.min(px(style.cover.x, W), W - cw), cy = Math.min(px(style.cover.y, H), H - ch);
      const out = next();
      graph.push(
        style.cover.mode === 'blur'
          ? `${cur}split[s0][s1];[s1]crop=${cw}:${ch}:${cx}:${cy},boxblur=20:3[bl];[s0][bl]overlay=${cx}:${cy}${out}`
          : `${cur}drawbox=x=${cx}:y=${cy}:w=${cw}:h=${ch}:color=black@0.95:t=fill${out}`,
      );
      cur = out;
    }

    if (opts.burnSubtitles) {
      // Needs a Khmer font on the machine (fonts-noto-core in the Docker image).
      const out = next();
      graph.push(`${cur}subtitles=subs.srt:force_style='FontName=Noto Sans Khmer,FontSize=${style.sub.size},PrimaryColour=${assColor(style.sub.color)},Outline=2,MarginV=${style.sub.marginV}'${out}`);
      cur = out;
    }

    if (project.logoPath) {
      const input = project.dubPath ? 2 : 1;
      args.push('-i', abs(project.logoPath));
      const lw = Math.max(8, px(style.logo.w, W));
      const out = next();
      graph.push(`[${input}:v]scale=${lw}:-1[lg];${cur}[lg]overlay=${px(style.logo.x, W)}:${px(style.logo.y, H)}${out}`);
      cur = out;
    }

    if (graph.length) args.push('-filter_complex', graph.join(';'));
    args.push('-map', cur === '[0:v]' ? '0:v' : cur, ...audioMap);
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'output.mp4');

    let last = -5;
    await run('ffmpeg', args, {
      cwd: dir,
      onLine: (line) => {
        const m = line.match(/time=(\d+):(\d+):([\d.]+)/);
        if (!m || !total) return;
        const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
        const pct = Math.min(99, Math.floor((sec / total) * 100));
        if (pct - last >= 5) {
          last = pct;
          this.status.set(id, 'RENDERING', pct).catch(() => undefined);
        }
      },
    });

    await this.db.project.update({ where: { id }, data: { outputPath: `${id}/output.mp4` } });
  }
}
