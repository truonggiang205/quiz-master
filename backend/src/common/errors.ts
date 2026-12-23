import { UnauthorizedException } from '@nestjs/common';

/**
 * Sent only when the session itself is unusable (missing, expired or revoked
 * token, locked account). The frontend signs the user out on this code and on
 * nothing else, so business errors must never use it.
 */
export const SESSION_INVALID = 'SESSION_INVALID';

export function sessionInvalid(message = 'Bạn chưa đăng nhập hoặc phiên đã hết hạn'): UnauthorizedException {
  return new UnauthorizedException({ message, error: SESSION_INVALID, statusCode: 401 });
}
