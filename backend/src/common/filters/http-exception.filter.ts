import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

interface ErrorBody {
  status: number;
  message: string;
  error: string;
}

const GENERIC: ErrorBody = {
  status: HttpStatus.INTERNAL_SERVER_ERROR,
  message: 'Hệ thống gặp sự cố. Vui lòng thử lại sau.',
  error: 'INTERNAL_ERROR',
};

/** Express middleware (body parser, multer) raises plain errors with a 4xx status. */
function fromMiddlewareError(exception: any): ErrorBody | null {
  const status = exception?.status ?? exception?.statusCode;
  if (!Number.isInteger(status) || status < 400 || status > 499) return null;
  return {
    status,
    message: status === 413 ? 'Dữ liệu gửi lên quá lớn' : 'Yêu cầu không hợp lệ',
    error: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST',
  };
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, message, error } = this.describe(exception);

    response.status(status).json({
      success: false,
      message,
      error,
      statusCode: status,
      timestamp: new Date().toISOString(),
    });
  }

  private describe(exception: unknown): ErrorBody {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') return { status, message: body, error: 'INTERNAL_ERROR' };
      const { message, error } = body as any;
      return {
        status,
        message: Array.isArray(message) ? message.join(', ') : message || GENERIC.message,
        error: error || GENERIC.error,
      };
    }

    if ((exception as any)?.code === 'ER_DATA_TOO_LONG') {
      return { status: HttpStatus.BAD_REQUEST, message: 'Nội dung nhập vào quá dài', error: 'BAD_REQUEST' };
    }
    const middlewareError = fromMiddlewareError(exception);
    if (middlewareError) return middlewareError;

    // Internal details (SQL, column names, paths) go to the log, never to the client.
    this.logger.error(
      exception instanceof Error ? exception.message : String(exception),
      exception instanceof Error ? exception.stack : undefined,
    );
    return GENERIC;
  }
}
