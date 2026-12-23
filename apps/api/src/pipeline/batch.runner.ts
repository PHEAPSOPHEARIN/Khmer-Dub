import { Injectable, OnModuleInit } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { PrismaService } from '../prisma.module';
import { LogService } from '../common/log.service';
import { SettingsService } from '../common/settings.service';
import { StatusService } from '../common/status.service';
import { abs } from '../common/paths';
import { DownloadStep } from './download.step';
import { TranscribeStep } from './transcribe.step';
import { TranslateStep } from './translate.step';
import { DubStep } from './dub.step';
import { RenderStep } from './render.step';
import { SrtImportStep } from './srt-import.step';

/** Auto-dub: runs every waiting project, first to last, through the whole process. */
@Injectable()
export class BatchRunner implements OnModuleInit {
  constructor(
    private db: PrismaService,
    private settings: SettingsService,
    private status: StatusService,
    private log: LogService,
    private download: DownloadStep,
    private transcribe: TranscribeStep,
    private translate: TranslateStep,
    private dub: DubStep,
    private render: RenderStep,
    private srtImport: SrtImportStep,
  ) {}

  /** After a restart, anything that was mid-run goes back to waiting. */
  async onModuleInit() {
    await this.db.project.updateMany({ where: { queueStatus: 'WORKING' }, data: { queueStatus: 'WAITING' } });
    await this.settings.update({ batchRunning: false });
  }

  async runAll() {
    await this.log.add('Auto-dub started');
    while ((await this.settings.get()).batchRunning) {
      const next = await this.db.project.findFirst({
        where: { queueStatus: 'WAITING' },
        orderBy: [{ queueOrder: 'asc' }, { createdAt: 'asc' }],
      });
      if (!next) break;
      await this.one(next.id);
    }
    await this.settings.update({ batchRunning: false });
    await this.log.add('Auto-dub finished');
  }

  private async one(id: string) {
    const s = await this.settings.get();
    await this.db.project.update({ where: { id }, data: { queueStatus: 'WORKING' } });
    try {
      let p = await this.db.project.findUniqueOrThrow({ where: { id } });

      if (s.skipExisting && p.outputPath && existsSync(abs(p.outputPath))) {
        await this.db.project.update({ where: { id }, data: { queueStatus: 'SKIPPED' } });
        await this.log.add(`${p.title}: skipped, dubbed file already exists`, 'info', id);
        return;
      }

      const useSrt = s.useExistingSrt && !!p.khmerSrtPath;
      let lineCount = await this.db.line.count({ where: { projectId: id } });
      const needAudio = !useSrt && lineCount === 0;

      if (!p.videoPath || (needAudio && !p.audioPath)) await this.download.run(id, { needAudio });

      if (lineCount === 0) {
        if (useSrt) await this.srtImport.run(id);
        else await this.transcribe.run(id);
        lineCount = await this.db.line.count({ where: { projectId: id } });
      }
      if (await this.db.line.count({ where: { projectId: id, km: '' } })) {
        await this.translate.run(id, true);
      }

      await this.dub.run(id, { mode: 'missing' });
      await this.render.run(id, { burnSubtitles: s.burnSubtitles, originalVolume: s.originalVolume, khmerVolume: s.khmerVolume });

      p = await this.db.project.findUniqueOrThrow({ where: { id } });
      await this.status.set(id, 'DONE', 100);
      await this.db.project.update({ where: { id }, data: { queueStatus: 'DONE' } });
    } catch (e) {
      await this.status.set(id, 'FAILED', 0, (e as Error).message.slice(0, 500));
      await this.db.project.update({ where: { id }, data: { queueStatus: 'FAILED' } });
    }
  }
}
