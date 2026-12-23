import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AdminSettingsService } from '../admin/admin-settings.service.js';

const ALLOW_DURING_MAINTENANCE_KEY = 'allowDuringMaintenance';
export const AllowDuringMaintenance = () => SetMetadata(ALLOW_DURING_MAINTENANCE_KEY, true);

export const MAINTENANCE_MESSAGE = 'Hệ thống đang bảo trì. Vui lòng quay lại sau.';

/** Khi bật chế độ bảo trì, chỉ Admin dùng được API. */
@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(
    private readonly settingsService: AdminSettingsService,
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    if (!(await this.settingsService.getSettings()).maintenanceMode) return true;

    const isAllowed = this.reflector.getAllAndOverride<boolean>(ALLOW_DURING_MAINTENANCE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isAllowed) return true;

    // Guard toàn cục chạy trước JwtAuthGuard nên phải tự đọc token
    const [scheme, token] = String(
      context.switchToHttp().getRequest().headers.authorization || '',
    ).split(' ');
    if (scheme === 'Bearer' && token) {
      const payload = await this.jwtService.verifyAsync(token).catch(() => null);
      if (payload?.role === 'ADMIN') return true;
    }
    throw new ServiceUnavailableException(MAINTENANCE_MESSAGE);
  }
}
