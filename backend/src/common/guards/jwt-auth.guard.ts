import { Injectable, ExecutionContext, CanActivate, Optional } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { getJwtSecret } from '../config/jwt.config.js';
import { sessionInvalid } from '../errors.js';
import { AccountAccessService } from '../../modules/auth/account-access.service.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @Optional() private readonly reflector?: Reflector,
    // Not @Optional(): Nest must refuse to start rather than skip the account
    // check. Only unit tests that build the guard by hand leave it out.
    private readonly accountAccess?: AccountAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector) {
      const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (isPublic === true) {
        return true;
      }
    }

    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      throw sessionInvalid();
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1].trim()) {
      throw sessionInvalid();
    }

    const token = parts[1].trim();
    let payload: any;
    try {
      payload = await this.jwtService.verifyAsync(token, { secret: getJwtSecret() });
    } catch {
      throw sessionInvalid();
    }
    if (!payload || !payload.sub || !payload.role) {
      throw sessionInvalid('Phiên đăng nhập không hợp lệ');
    }

    // Outside the try block: a database outage must surface as a server error,
    // not sign every user out. The role comes from the database, so a demotion
    // applies immediately.
    request.user = this.accountAccess
      ? await this.accountAccess.resolve(payload)
      : { id: payload.sub, email: payload.email, role: payload.role, name: payload.name };
    return true;
  }
}
