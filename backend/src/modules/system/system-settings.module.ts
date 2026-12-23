import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminSettingsService } from '../admin/admin-settings.service.js';
import { MaintenanceGuard } from './maintenance.guard.js';
import { SystemSettingEntity } from './system-setting.entity.js';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([SystemSettingEntity])],
  providers: [AdminSettingsService, { provide: APP_GUARD, useClass: MaintenanceGuard }],
  exports: [AdminSettingsService],
})
export class SystemSettingsModule {}
