import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { BATCH_QUEUE, PIPELINE_QUEUE } from '../pipeline/pipeline.processor';
import { EditController, ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { QueueController } from './queue.controller';
import { QueueService } from './queue.service';

@Module({
  imports: [BullModule.registerQueue({ name: PIPELINE_QUEUE }, { name: BATCH_QUEUE })],
  controllers: [ProjectsController, EditController, QueueController],
  providers: [ProjectsService, QueueService],
})
export class ProjectsModule {}
