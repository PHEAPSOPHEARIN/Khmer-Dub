import { Injectable } from '@nestjs/common';
import { Stage } from '@prisma/client';
import { PrismaService } from '../prisma.module';
import { LogService } from './log.service';

const LABEL: Record<string, string> = {
  DOWNLOADING: 'Downloading video',
  TRANSCRIBING: 'Transcribing Chinese speech',
  READY: 'Chinese transcript ready',
  TRANSLATING: 'Translating to Khmer',
  TRANSLATED: 'Khmer text ready',
  DUBBING: 'Generating Khmer voice',
  DUBBED: 'Khmer voice ready',
  RENDERING: 'Rendering final video',
  DONE: 'Dubbed video exported',
};

@Injectable()
export class StatusService {
  constructor(private db: PrismaService, private log: LogService) {}

  async set(id: string, stage: Stage, progress = 0, error: string | null = null) {
    const p = await this.db.project.update({ where: { id }, data: { stage, progress, error } });
    if (error) await this.log.add(`${p.title}: ${error}`, 'error', id);
    else if ((progress === 0 || progress === 100) && LABEL[stage]) await this.log.add(`${p.title}: ${LABEL[stage]}`, 'info', id);
    return p;
  }
}
