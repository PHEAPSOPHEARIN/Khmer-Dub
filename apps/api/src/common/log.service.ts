import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.module';

@Injectable()
export class LogService {
  constructor(private db: PrismaService) {}

  async add(message: string, level: 'info' | 'error' = 'info', projectId?: string) {
    await this.db.log.create({ data: { message: message.slice(0, 500), level, projectId } }).catch(() => undefined);
  }

  recent(limit = 200) {
    return this.db.log.findMany({ orderBy: { id: 'desc' }, take: limit }).then((rows) => rows.reverse());
  }
}
