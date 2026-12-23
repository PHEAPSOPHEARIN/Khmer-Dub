import { Global, Module } from '@nestjs/common';
import { LogService } from './log.service';
import { SettingsService } from './settings.service';
import { StatusService } from './status.service';

@Global()
@Module({ providers: [LogService, SettingsService, StatusService], exports: [LogService, SettingsService, StatusService] })
export class CommonModule {}
