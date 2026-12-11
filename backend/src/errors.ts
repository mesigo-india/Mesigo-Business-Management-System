import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import { getConfig } from './config';
import { logger } from './logger';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly messageGu: string,
    readonly messageEn: string,
  ) {
    super(code);
  }
}

export function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path.length ? issue.path.join('.') : 'body';
    throw new AppError(400, 'VALIDATION', `આ ખાનું તપાસો: ${path}`, `Check this field: ${path}`);
  }
  return result.data;
}

export function sendError(res: Response, status: number, code: string, messageGu: string, messageEn: string) {
  res.status(status).json({ error: { code, messageGu, messageEn } });
}

@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof AppError) {
      sendError(res, exception.status, exception.code, exception.messageGu, exception.messageEn);
      return;
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 404) {
        sendError(res, 404, 'NOT_FOUND', 'આ પાનું મળ્યું નથી.', 'That page was not found.');
        return;
      }
      sendError(res, status, 'HTTP', 'આ વિનંતી સ્વીકારાઈ નથી.', 'This request was not accepted.');
      return;
    }
    if (exception instanceof ZodError) {
      sendError(res, 400, 'VALIDATION', 'આ ખાનું તપાસો: query', 'Check this field: query');
      return;
    }
    const message = exception instanceof Error ? exception.message : '';
    if (message.includes('posted journal cannot') || message.includes('lines of a posted journal')) {
      sendError(res, 409, 'IMMUTABLE', 'પોસ્ટ થયેલ રોજમેળ બદલાતો નથી.', 'A posted journal cannot be changed.');
      return;
    }
    if (message.includes('journal not balanced') || message.includes('mixed currency journal')) {
      sendError(res, 409, 'UNBALANCED', 'ડેબિટ અને ક્રેડિટ બરાબર નથી. પોસ્ટ અટક્યું.', 'Debit and credit are not equal. Posting stopped.');
      return;
    }
    logger.error({ name: exception instanceof Error ? exception.name : 'Error' }, 'unhandled');
    sendError(res, 500, 'INTERNAL', 'આ કામ અટક્યું. ફરી પ્રયાસ કરો.', 'This action stopped. Try again.');
  }
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
}

export function originGuard(req: Request, res: Response, next: NextFunction) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next();
    return;
  }
  const origin = req.header('origin');
  if (!origin || origin === getConfig().webOrigin) {
    next();
    return;
  }
  sendError(res, 403, 'ORIGIN', 'આ વિનંતી સ્વીકારાઈ નથી.', 'This request was not accepted.');
}
