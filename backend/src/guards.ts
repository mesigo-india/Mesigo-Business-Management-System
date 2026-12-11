import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { getConfig, SESSION_COOKIE } from './config';
import { hashSession } from './crypto';
import { AppError } from './errors';
import { PrismaService } from './prisma.service';
import { toAuthUser, userAccessInclude, type AuthUser } from './types';

export const Public = () => SetMetadata('isPublic', true);
export const Require = (...codes: string[]) => SetMetadata('permissions', codes);

export type RequestWithUser = Request & { user?: AuthUser };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = request.cookies?.[SESSION_COOKIE];
    if (!token || typeof token !== 'string') {
      throw new AppError(401, 'UNAUTHENTICATED', 'પ્રવેશ કરો.', 'Sign in.');
    }
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSession(token) },
      include: { user: { include: userAccessInclude } },
    });
    if (!session || session.expiresAt.getTime() <= Date.now() || !session.user.active) {
      throw new AppError(401, 'UNAUTHENTICATED', 'પ્રવેશ કરો.', 'Sign in.');
    }
    request.user = toAuthUser(session.user, session.id);
    return true;
  }
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const required = this.reflector.getAllAndOverride<string[]>('permissions', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const granted = request.user?.permissions ?? [];
    if (required.every((code) => granted.includes(code))) return true;
    throw new AppError(403, 'FORBIDDEN', 'આ કામની પરવાનગી નથી.', 'You do not have permission for this.');
  }
}

export function cookieSecure(): boolean {
  return getConfig().cookieSecure;
}
