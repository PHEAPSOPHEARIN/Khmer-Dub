import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../prisma.module';
import { abs, STORAGE_DIR } from '../common/paths';
import { platformOf } from './platforms';

export const DOWNLOADS_QUEUE = 'downloads';
export const downloadDir = (id: string) => join(STORAGE_DIR, '_downloads', id);

/** Videos saved for their own sake; they are not part of the dubbing queue. */
@Injectable()
export class DownloadsService implements OnModuleInit {
  constructor(private db: PrismaService, @InjectQueue(DOWNLOADS_QUEUE) private queue: Queue) {}

  /** After a restart, anything unfinished is queued again. */
  async onModuleInit() {
    await this.db.download.updateMany({ where: { status: 'DOWNLOADING' }, data: { status: 'WAITING', progress: 0 } });
    const waiting = await this.db.download.findMany({ where: { status: 'WAITING' }, orderBy: { createdAt: 'asc' } });
    for (const d of waiting) await this.enqueue(d.id);
  }

  list() {
    return this.db.download.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
  }

  async add(urls: string[]) {
    const links = urls.map((url) => ({ url, platform: platformOf(url) }));
    const bad = links.find((l) => !l.platform);
    if (bad) throw new BadRequestException(`Only YouTube, Bilibili, Facebook and TikTok links are supported: ${bad.url}`);

    for (const { url, platform } of links) {
      const row = await this.db.download.create({ data: { url, platform: platform!, title: url.slice(0, 200) } });
      await this.enqueue(row.id);
    }
    return { added: links.length };
  }

  async retry(id: string) {
    const r = await this.db.download.updateMany({ where: { id, status: 'FAILED' }, data: { status: 'WAITING', error: null, progress: 0 } });
    if (r.count) await this.enqueue(id);
    return { retried: r.count };
  }

  async remove(id: string) {
    const row = await this.find(id);
    if (row.status === 'DOWNLOADING') throw new ConflictException('Wait for this download to finish, then remove it');
    await this.db.download.delete({ where: { id } });
    await rm(downloadDir(id), { recursive: true, force: true });
    return { removed: 1 };
  }

  /** Path on disk and the name the browser should save it as. */
  async file(id: string) {
    const row = await this.find(id);
    if (!row.filePath) throw new NotFoundException('This video has not been downloaded yet');
    const name = row.title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').slice(0, 120) || 'video';
    return { path: abs(row.filePath), name: `${name}.mp4` };
  }

  private async find(id: string) {
    const row = await this.db.download.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Download not found');
    return row;
  }

  private enqueue(id: string) {
    return this.queue.add('fetch', { id }, { jobId: id, removeOnComplete: true, removeOnFail: true });
  }
}
