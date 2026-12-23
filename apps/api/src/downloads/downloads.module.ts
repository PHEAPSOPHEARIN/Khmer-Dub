import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { DownloadsController } from './downloads.controller';
import { DownloadsProcessor } from './downloads.processor';
import { DOWNLOADS_QUEUE, DownloadsService } from './downloads.service';

@Module({
  imports: [BullModule.registerQueue({ name: DOWNLOADS_QUEUE })],
  controllers: [DownloadsController],
  providers: [DownloadsService, DownloadsProcessor],
})
export class DownloadsModule {}
