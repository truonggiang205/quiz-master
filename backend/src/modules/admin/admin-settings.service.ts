import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemSettingEntity } from '../system/system-setting.entity.js';

export interface SystemSettings {
  allowRegistration: boolean;
  maintenanceMode: boolean;
}

const DEFAULT_SETTINGS: SystemSettings = {
  allowRegistration: true,
  maintenanceMode: false,
};

// Cài đặt được đọc ở mọi request, nên giữ bản đọc gần nhất trong thời gian ngắn
const CACHE_TTL_MS = 10_000;

@Injectable()
export class AdminSettingsService {
  private readonly logger = new Logger(AdminSettingsService.name);
  private cache: { value: SystemSettings; expiresAt: number } | null = null;

  constructor(
    @InjectRepository(SystemSettingEntity)
    private readonly settingRepo: Repository<SystemSettingEntity>,
  ) {}

  async getSettings(): Promise<SystemSettings> {
    if (this.cache && this.cache.expiresAt > Date.now()) return this.cache.value;

    let value: SystemSettings;
    try {
      const rows = await this.settingRepo.find();
      value = { ...DEFAULT_SETTINGS };
      for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof SystemSettings)[]) {
        const row = rows.find((r) => r.settingKey === key);
        if (row) value[key] = row.settingValue === 'true';
      }
    } catch (err: any) {
      // Không để lỗi đọc cài đặt làm sập toàn bộ API: giữ giá trị gần nhất, hoặc mặc định
      this.logger.warn(`Không đọc được bảng system_settings: ${err?.message}`);
      value = this.cache?.value ?? { ...DEFAULT_SETTINGS };
    }
    this.cache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
    return value;
  }

  async updateSettings(updates: Partial<SystemSettings>): Promise<SystemSettings> {
    const rows = (Object.keys(DEFAULT_SETTINGS) as (keyof SystemSettings)[])
      .filter((key) => typeof updates?.[key] === 'boolean')
      .map((key) => ({ settingKey: key, settingValue: String(updates[key]) }));

    if (rows.length > 0) {
      try {
        await this.settingRepo.save(rows);
      } catch (err: any) {
        if (err?.code === 'ER_NO_SUCH_TABLE') {
          throw new ServiceUnavailableException(
            'Chưa lưu được cài đặt: cơ sở dữ liệu chưa chạy migration system_settings',
          );
        }
        throw err;
      }
    }
    this.cache = null;
    return this.getSettings();
  }
}
