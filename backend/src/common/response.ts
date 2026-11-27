import {
  ArgumentsHost,
  CallHandler,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';

/**
 * Consistent JSON shape for every endpoint (web + mobile):
 *   success: { "data": <payload> }
 *   error:   { "error": { "code": "SOME_CODE", "message": "Human readable" } }
 */
export const SKIP_ENVELOPE = 'skipEnvelope';
/** Use on streaming (SSE) or raw endpoints such as payment webhooks. */
export const SkipEnvelope = () => SetMetadata(SKIP_ENVELOPE, true);

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_ENVELOPE, [ctx.getHandler(), ctx.getClass()]);
    if (skip) return next.handle();
    return next.handle().pipe(map((data: unknown) => ({ data: data ?? null })));
  }
}

const STATUS_CODES: Partial<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('ErrorFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return; // e.g. an SSE stream already started

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      let code = STATUS_CODES[status] ?? 'ERROR';
      let message = exception.message;
      if (typeof body === 'object' && body !== null) {
        const b = body as { code?: string; message?: string | string[] };
        if (b.code) code = b.code;
        if (b.message) message = Array.isArray(b.message) ? b.message.join('; ') : b.message;
      }
      res.status(status).json({ error: { code, message } });
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' } });
  }
}
