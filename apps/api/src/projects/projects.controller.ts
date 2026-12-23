import {
  Body, Controller, Delete, Get, Header, MessageEvent, Param, Patch, Post, Sse, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { INCOMING_DIR } from '../common/paths';
import { Observable, distinctUntilChanged, from, interval, map, switchMap } from 'rxjs';
import { ProjectsService } from './projects.service';
import {
  BulkLinesDto, CharacterDto, DubDto, NewLineDto, RenderDto, TranslateDto, UpdateCharacterDto, UpdateLineDto, UpdateProjectDto,
} from './dto';

@Controller('projects')
export class ProjectsController {
  constructor(private projects: ProjectsService) {}

  @Get(':id') get(@Param('id') id: string) { return this.projects.get(id); }
  @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateProjectDto) { return this.projects.update(id, dto); }
  @Delete(':id') remove(@Param('id') id: string) { return this.projects.remove(id); }

  /** Server-sent events: pushes {stage, progress, error} whenever it changes. */
  @Sse(':id/events')
  events(@Param('id') id: string): Observable<MessageEvent> {
    return interval(1000).pipe(
      switchMap(() => from(this.projects.status(id))),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      map((data) => ({ data: data ?? {} })),
    );
  }

  @Post(':id/prepare') prepare(@Param('id') id: string) { return this.projects.prepare(id); }
  @Post(':id/translate') translate(@Param('id') id: string, @Body() dto: TranslateDto) {
    return this.projects.translate(id, dto.onlyEmpty, dto.ids);
  }
  @Post(':id/dub') dub(@Param('id') id: string, @Body() dto: DubDto) { return this.projects.dub(id, dto); }
  @Get(':id/check') check(@Param('id') id: string) { return this.projects.check(id); }
  @Post(':id/media') media(@Param('id') id: string) { return this.projects.buildMedia(id); }
  @Patch(':id/style') style(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.projects.updateStyle(id, body); }

  @Post(':id/logo')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({ destination: INCOMING_DIR, filename: (_r, f, cb) => cb(null, `${randomUUID()}${extname(f.originalname)}`) }),
    limits: { fileSize: 10 * 1024 * 1024 },
  }))
  logo(@Param('id') id: string, @UploadedFile() file: Express.Multer.File) { return this.projects.setLogo(id, file); }
  @Delete(':id/logo') removeLogo(@Param('id') id: string) { return this.projects.removeLogo(id); }

  @Post(':id/lines') addLine(@Param('id') id: string, @Body() dto: NewLineDto) { return this.projects.addLine(id, dto); }
  @Post(':id/lines/bulk') bulk(@Param('id') id: string, @Body() dto: BulkLinesDto) { return this.projects.bulk(id, dto); }
  @Post(':id/render') render(@Param('id') id: string, @Body() dto: RenderDto) { return this.projects.render(id, dto); }

  @Get(':id/subtitles.srt')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="khmer.srt"')
  srt(@Param('id') id: string) { return this.projects.srt(id); }

  @Post(':id/characters') addCharacter(@Param('id') id: string, @Body() dto: CharacterDto) {
    return this.projects.addCharacter(id, dto);
  }
}

@Controller()
export class EditController {
  constructor(private projects: ProjectsService) {}

  @Patch('characters/:id') updateCharacter(@Param('id') id: string, @Body() dto: UpdateCharacterDto) {
    return this.projects.updateCharacter(id, dto);
  }
  @Delete('characters/:id') removeCharacter(@Param('id') id: string) { return this.projects.removeCharacter(id); }
  @Patch('lines/:id') updateLine(@Param('id') id: string, @Body() dto: UpdateLineDto) {
    return this.projects.updateLine(id, dto);
  }
}
