import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { AdminSettingsService } from '../../admin/admin-settings.service.js';
import { AuthController } from '../../auth/auth.controller.js';
import { MaintenanceGuard } from '../maintenance.guard.js';

function fakeRepo() {
  const rows = new Map<string, string>();
  return {
    find: vi.fn(async () => [...rows].map(([settingKey, settingValue]) => ({ settingKey, settingValue }))),
    save: vi.fn(async (items: any[]) => items.forEach((i) => rows.set(i.settingKey, i.settingValue))),
  };
}

const httpContext = (authorization?: string) =>
  ({
    getType: () => 'http',
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }),
  }) as any;

describe('Cài đặt hệ thống', () => {
  it('lưu vào DB nên còn nguyên sau khi khởi động lại', async () => {
    const repo = fakeRepo();
    await new AdminSettingsService(repo as any).updateSettings({ allowRegistration: false });
    await expect(new AdminSettingsService(repo as any).getSettings())
      .resolves.toEqual({ allowRegistration: false, maintenanceMode: false });
  });

  it('chưa có bảng: đọc trả về mặc định, lưu báo lỗi rõ ràng thay vì báo thành công', async () => {
    const missing = Object.assign(new Error('no table'), { code: 'ER_NO_SUCH_TABLE' });
    const service = new AdminSettingsService({
      find: async () => { throw missing; },
      save: async () => { throw missing; },
    } as any);
    await expect(service.getSettings()).resolves.toEqual({ allowRegistration: true, maintenanceMode: false });
    await expect(service.updateSettings({ maintenanceMode: true })).rejects.toThrow(ServiceUnavailableException);
  });

  it('tắt đăng ký thì chặn đăng ký mới', async () => {
    const auth = { register: vi.fn() };
    const controller = new AuthController(
      auth as any, { getSettings: async () => ({ allowRegistration: false, maintenanceMode: false }) } as any,
    );
    await expect(controller.register({} as any)).rejects.toThrow(ForbiddenException);
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('bảo trì: chặn mọi người trừ Admin', async () => {
    const jwt = {
      verifyAsync: async (token: string) => {
        if (token === 'bad') throw new Error('invalid');
        return { role: token };
      },
    };
    const settings = { allowRegistration: true, maintenanceMode: true };
    const guard = new MaintenanceGuard(
      { getSettings: async () => settings } as any, { getAllAndOverride: () => undefined } as any, jwt as any,
    );
    await expect(guard.canActivate(httpContext('Bearer ADMIN'))).resolves.toBe(true);
    for (const header of [undefined, 'Bearer STUDENT', 'Bearer TEACHER', 'Bearer bad']) {
      await expect(guard.canActivate(httpContext(header))).rejects.toThrow(ServiceUnavailableException);
    }
    settings.maintenanceMode = false;
    await expect(guard.canActivate(httpContext())).resolves.toBe(true);
  });
});
