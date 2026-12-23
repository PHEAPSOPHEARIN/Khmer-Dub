import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { DownloadStep } from './download.step';
import { TranscribeStep } from './transcribe.step';
import { TranslateStep } from './translate.step';
import { DubStep } from './dub.step';
import { RenderStep } from './render.step';
import { MediaStep } from './media.step';
import { SrtImportStep } from './srt-import.step';
import { BatchRunner } from './batch.runner';
import { BATCH_QUEUE, BatchProcessor, PIPELINE_QUEUE, PipelineProcessor } from './pipeline.processor';

@Module({
  imports: [BullModule.registerQueue({ name: PIPELINE_QUEUE }, { name: BATCH_QUEUE })],
  providers: [DownloadStep, TranscribeStep, TranslateStep, DubStep, RenderStep, MediaStep, SrtImportStep, BatchRunner, PipelineProcessor, BatchProcessor],
})
export class PipelineModule {}
