import { Body, Controller, Get, Post, Put, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { INCOMING_DIR } from '../common/paths';
import { LogService } from '../common/log.service';
import { SettingsService } from '../common/settings.service';
import { IdsDto, LinksDto, MoveDto, SettingsDto } from './dto';
import { QueueService } from './queue.service';

@Controller()
export class QueueController {
  constructor(private queue: QueueService, private settings: SettingsService, private logs: LogService) {}

  @Get('queue') list() { return this.queue.list(); }

  @Post('queue/links') links(@Body() dto: LinksDto) { return this.queue.addLinks(dto.urls, dto.context); }

  @Post('queue/upload')
  @UseInterceptors(
    FilesInterceptor('files', 1000, {
      storage: diskStorage({
        destination: INCOMING_DIR,
        filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname)}`),
      }),
      limits: { fileSize: 8 * 1024 ** 3 },
    }),
  )
  upload(@UploadedFiles() files: Express.Multer.File[]) { return this.queue.addUploads(files ?? []); }

  @Post('queue/apply-style') applyStyle(@Body() body: { fromId: string }) { return this.queue.applyStyle(body.fromId); }
  @Post('queue/move') move(@Body() dto: MoveDto) { return this.queue.move(dto.id, dto.direction); }
  @Post('queue/remove') remove(@Body() dto: IdsDto) { return this.queue.remove(dto.ids ?? []); }
  @Post('queue/clear') clear() { return this.queue.remove(undefined); }
  @Post('queue/retry') retry(@Body() dto: IdsDto) { return this.queue.retry(dto.ids); }
  @Post('queue/start') start() { return this.queue.start(); }
  @Post('queue/stop') stop() { return this.queue.stop(); }

  @Get('settings') getSettings() { return this.settings.get(); }
  @Put('settings') putSettings(@Body() dto: SettingsDto) { return this.settings.update(dto); }

  @Get('logs') logList(@Query('limit') limit?: string) { return this.logs.recent(Math.min(Number(limit) || 200, 1000)); }
}
