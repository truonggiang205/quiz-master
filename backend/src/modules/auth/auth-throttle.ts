import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModuleOptions } from '@nestjs/throttler';

const MINUTE = 60_000;

const emailOf = (req: any): string => String(req.body?.email ?? '').trim().toLowerCase().slice(0, 255);
const byAccountAndIp = (req: any): string => `${emailOf(req)}|${req.ip}`;
const byAccount = (req: any): string => emailOf(req);

const bySession = (req: any): string => req.headers?.authorization?.trim().split(/\s+/).pop() ?? req.ip;

function accountLimit(fallback: number): number {
  const configured = Number(process.env.AUTH_RATE_LIMIT_PER_ACCOUNT);
  return Number.isInteger(configured) && configured > 0 ? configured : fallback;
}

/**
 * `ip` is deliberately loose because a whole classroom usually shares one
 * public address. `account` is the limit that actually stops password guessing.
 */
export const authThrottlerOptions = (): ThrottlerModuleOptions => ({
  throttlers: [
    { name: 'ip', ttl: MINUTE, limit: 300 },
    { name: 'account', ttl: 5 * MINUTE, limit: () => accountLimit(10), getTracker: byAccountAndIp },
  ],
});

/** Endpoints that send an email: counted per address whatever the caller's IP. */
export const OTP_EMAIL_LIMIT = {
  account: { ttl: 15 * MINUTE, limit: () => accountLimit(5), getTracker: byAccount },
};

/** Signed-in requests carry no email, and a classroom shares one IP, so count per session. */
export const SESSION_LIMIT = {
  account: { ttl: 5 * MINUTE, limit: () => accountLimit(10), getTracker: bySession },
};

@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected async throwThrottlingException(_context: ExecutionContext): Promise<void> {
    throw new HttpException(
      { message: 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.', error: 'TOO_MANY_REQUESTS' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
