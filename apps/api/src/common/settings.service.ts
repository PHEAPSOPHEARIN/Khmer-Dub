import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.module';

@Injectable()
export class SettingsService {
  constructor(private db: PrismaService) {}

  get() {
    return this.db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  }

  update(data: Partial<{ skipExisting: boolean; useExistingSrt: boolean; burnSubtitles: boolean; originalVolume: number; khmerVolume: number; batchRunning: boolean }>) {
    return this.db.settings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  }
}
