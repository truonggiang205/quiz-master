import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { sessionInvalid } from '../errors.js';

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    if (request.user) {
      return request.user;
    }
    throw sessionInvalid('Không tìm thấy thông tin xác thực');
  },
);
