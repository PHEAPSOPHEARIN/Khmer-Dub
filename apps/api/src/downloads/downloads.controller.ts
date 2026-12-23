import { Body, Controller, Delete, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { LinksDto } from '../projects/dto';
import { DownloadsService } from './downloads.service';

@Controller('downloads')
export class DownloadsController {
  constructor(private downloads: DownloadsService) {}

  @Get() list() { return this.downloads.list(); }
  @Post() add(@Body() dto: LinksDto) { return this.downloads.add(dto.urls); }
  @Post(':id/retry') retry(@Param('id') id: string) { return this.downloads.retry(id); }
  @Delete(':id') remove(@Param('id') id: string) { return this.downloads.remove(id); }

  /** Sends the video as an attachment, so the browser saves it instead of playing it. */
  @Get(':id/file')
  async file(@Param('id') id: string, @Res() res: Response) {
    const { path, name } = await this.downloads.file(id);
    res.download(path, name);
  }
}
