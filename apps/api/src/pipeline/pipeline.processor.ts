import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { StatusService } from '../common/status.service';
import { DownloadStep } from './download.step';
import { TranscribeStep } from './transcribe.step';
import { TranslateStep } from './translate.step';
import { DubStep } from './dub.step';
import { RenderStep, RenderOptions } from './render.step';
import { DubOptions } from './dub.step';
import { MediaStep } from './media.step';
import { BatchRunner } from './batch.runner';

export const PIPELINE_QUEUE = 'pipeline'; // single-project actions started from the editor
export const BATCH_QUEUE = 'batch';       // auto-dub over the whole queue, one video at a time

type JobData = { projectId: string; onlyEmpty?: boolean; ids?: string[]; dub?: DubOptions; render?: RenderOptions };

@Processor(PIPELINE_QUEUE, { concurrency: 2 })
export class PipelineProcessor extends WorkerHost {
  constructor(
    @InjectQueue(PIPELINE_QUEUE) private queue: Queue,
    private status: StatusService,
    private download: DownloadStep,
    private transcribe: TranscribeStep,
    private translate: TranslateStep,
    private dub: DubStep,
    private render: RenderStep,
    private media: MediaStep,
  ) {
    super();
  }

  async process(job: Job<JobData>) {
    const { projectId } = job.data;
    try {
      switch (job.name) {
        case 'prepare':
          await this.download.run(projectId);
          await this.queue.add('transcribe', { projectId }); // chain the next step
          return;
        case 'media':
          await this.media.run(projectId).catch(() => undefined); // never marks the project as failed
          return;
        case 'transcribe':
          await this.transcribe.run(projectId);
          await this.status.set(projectId, 'READY', 100);
          return;
        case 'translate':
          await this.translate.run(projectId, job.data.onlyEmpty, job.data.ids);
          await this.status.set(projectId, 'TRANSLATED', 100);
          return;
        case 'dub':
          await this.dub.run(projectId, job.data.dub);
          await this.status.set(projectId, 'DUBBED', 100);
          return;
        case 'render':
          await this.render.run(projectId, job.data.render);
          await this.status.set(projectId, 'DONE', 100);
          return;
      }
    } catch (e) {
      await this.status.set(projectId, 'FAILED', 0, (e as Error).message.slice(0, 500));
      throw e;
    }
  }
}

/** concurrency 1 keeps the queue strictly first-to-last */
@Processor(BATCH_QUEUE, { concurrency: 1 })
export class BatchProcessor extends WorkerHost {
  constructor(private runner: BatchRunner) {
    super();
  }
  async process() {
    await this.runner.runAll();
  }
}
