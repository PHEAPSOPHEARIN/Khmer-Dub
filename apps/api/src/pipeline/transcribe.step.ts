import { Injectable } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { PrismaService } from '../prisma.module';
import { StatusService } from '../common/status.service';
import { abs } from '../common/paths';

interface WhisperSegment { start: number; end: number; text: string }

/** audio.mp3 -> timed Chinese lines (Whisper API) */
@Injectable()
export class TranscribeStep {
  constructor(private db: PrismaService, private status: StatusService) {}

  async run(id: string) {
    const project = await this.db.project.findUniqueOrThrow({ where: { id } });
    if (!project.audioPath) throw new Error('No audio extracted yet');
    await this.status.set(id, 'TRANSCRIBING', 10);

    const form = new FormData();
    form.append('file', new Blob([await readFile(abs(project.audioPath))]), 'audio.mp3');
    form.append('model', 'whisper-1');
    form.append('language', 'zh');
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'segment');
    form.append('prompt', '以下是普通话的句子。'); // nudges Whisper toward Simplified Chinese

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Whisper error ${res.status}: ${(await res.text()).slice(0, 300)}`);

    const data = (await res.json()) as { segments?: WhisperSegment[] };
    const segments = (data.segments ?? []).filter((s) => s.text.trim());

    await this.db.$transaction([
      this.db.line.deleteMany({ where: { projectId: id } }),
      this.db.line.createMany({
        data: segments.map((s, i) => ({ projectId: id, index: i, start: s.start, end: s.end, zh: s.text.trim() })),
      }),
    ]);
  }
}
