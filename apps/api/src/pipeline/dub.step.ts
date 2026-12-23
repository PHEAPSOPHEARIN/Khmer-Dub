import { Injectable } from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../prisma.module';
import { StatusService } from '../common/status.service';
import { abs, projectDir } from '../common/paths';
import { probeDuration, run } from '../common/exec';

const DEFAULT_VOICE: Record<string, string> = {
  male: 'km-KH-PisethNeural',
  female: 'km-KH-SreymomNeural',
  unknown: 'km-KH-PisethNeural',
};
const MAX_SPEEDUP = 1.6;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface DubOptions {
  /** missing = only lines without a voice, all = everything, lines = just the given ids */
  mode?: 'missing' | 'all' | 'lines';
  ids?: string[];
}

/** Khmer lines -> one voice clip per line (Azure TTS) -> dub.mp3 aligned to the video timeline */
@Injectable()
export class DubStep {
  constructor(private db: PrismaService, private status: StatusService) {}

  async run(id: string, opts: DubOptions = {}) {
    const mode = opts.mode ?? 'missing';
    const lines = await this.db.line.findMany({ where: { projectId: id }, orderBy: { index: 'asc' }, include: { character: true } });
    const dir = projectDir(id);
    await mkdir(join(dir, 'tts'), { recursive: true });
    await this.status.set(id, 'DUBBING', 0);

    if (!lines.some((l) => l.km.trim())) throw new Error('No Khmer text to dub. Translate first.');
    const todo = lines.filter(
      (l) => l.km.trim() && (mode === 'all' || (mode === 'missing' && !l.ttsPath) || (mode === 'lines' && opts.ids?.includes(l.id))),
    );

    let done = 0;
    for (let i = 0; i < todo.length; i += 4) {
      await Promise.all(
        todo.slice(i, i + 4).map(async (line) => {
          const voice = line.character?.voice || DEFAULT_VOICE[line.character?.gender ?? 'unknown'] || DEFAULT_VOICE.unknown;
          const raw = join(dir, 'tts', `${line.id}.raw.mp3`);
          const fit = join(dir, 'tts', `${line.id}.mp3`);
          await writeFile(raw, await this.synthesize(line.km, voice));

          // A speed chosen by the person wins; otherwise speed up (never slow down) to fit before the next line.
          const idx = lines.findIndex((x) => x.id === line.id);
          const next = lines[idx + 1];
          const slot = Math.max(line.end - line.start, next ? next.start - line.start : line.end - line.start + 1);
          const dur = await probeDuration(raw);
          const factor = line.speed ?? Math.min(MAX_SPEEDUP, Math.max(1, dur / slot));
          if (Math.abs(factor - 1) > 0.02) await run('ffmpeg', ['-y', '-i', raw, '-filter:a', `atempo=${factor.toFixed(3)}`, fit]);
          else await run('ffmpeg', ['-y', '-i', raw, '-c', 'copy', fit]);

          await this.db.line.update({ where: { id: line.id }, data: { ttsPath: `${id}/tts/${line.id}.mp3`, ttsDur: await probeDuration(fit) } });
          done++;
          await this.status.set(id, 'DUBBING', Math.round((done / Math.max(1, todo.length)) * 90));
        }),
      );
    }

    // Mix every line that has a voice onto one timeline.
    const voiced = await this.db.line.findMany({ where: { projectId: id, ttsPath: { not: null } }, orderBy: { start: 'asc' } });
    if (!voiced.length) throw new Error('No voice clips were created');
    const script =
      voiced.map((c, i) => `[${i}:a]adelay=${Math.round(c.start * 1000)}|${Math.round(c.start * 1000)}[d${i}]`).join(';') +
      `;${voiced.map((_, i) => `[d${i}]`).join('')}amix=inputs=${voiced.length}:normalize=0[out]`;
    await writeFile(join(dir, 'mix.txt'), script);
    await run('ffmpeg', ['-y', ...voiced.flatMap((c) => ['-i', abs(c.ttsPath!)]), '-filter_complex_script', join(dir, 'mix.txt'), '-map', '[out]', join(dir, 'dub.mp3')]);

    await this.db.project.update({ where: { id }, data: { dubPath: `${id}/dub.mp3`, dubRev: { increment: 1 } } });
  }

  private async synthesize(text: string, voice: string): Promise<Buffer> {
    const region = process.env.AZURE_SPEECH_REGION ?? 'southeastasia';
    const ssml = `<speak version="1.0" xml:lang="km-KH" xmlns="http://www.w3.org/2001/10/synthesis"><voice name="${voice}">${esc(text)}</voice></speak>`;
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY ?? '',
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'khmer-dub',
      },
      body: ssml,
    });
    if (!res.ok) throw new Error(`Azure TTS error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
}
