import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from './prisma.module';
import { CommonModule } from './common/common.module';
import { ProjectsModule } from './projects/projects.module';
import { PipelineModule } from './pipeline/pipeline.module';
import { DownloadsModule } from './downloads/downloads.module';

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: Number(process.env.REDIS_PORT ?? 6379),
      },
    }),
    PrismaModule,
    CommonModule,
    ProjectsModule,
    DownloadsModule,
    // The worker runs inside the API process for simplicity.
    // To scale, create a second entrypoint that imports only PipelineModule.
    PipelineModule,
  ],
})
export class AppModule {}
