import { Inject, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { hashPassword, hashSession, newSessionToken, verifyPassword } from './crypto';
import { getConfig, SESSION_COOKIE, sessionCookieOptions } from './config';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { PrismaService } from './prisma.service';
import { toAuthUser, userAccessInclude, type AuthUser } from './types';

const failures = new Map<string, { count: number; resetAt: number }>();

export function clearLoginFailures() {
  failures.clear();
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, res: Response) {
    const key = email.trim().toLowerCase();
    const slot = failures.get(key);
    if (slot && slot.resetAt > Date.now() && slot.count >= 8) {
      throw new AppError(429, 'RATE_LIMIT', 'થોડી વાર પછી ફરી પ્રયાસ કરો.', 'Wait and try again.');
    }
    const user = await this.prisma.user.findUnique({ where: { email: key }, include: userAccessInclude });
    const valid = user?.active ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !valid) {
      const now = Date.now();
      const current = failures.get(key);
      if (!current || current.resetAt <= now) failures.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
      else current.count += 1;
      await this.audit.append(this.prisma, {
        action: 'auth.login_failed',
        entityType: 'session',
        entityId: 'anonymous',
        summary: 'failed login',
      });
      throw new AppError(401, 'INVALID_LOGIN', 'ઇમેઇલ અથવા ગુપ્ત શબ્દ ખોટો છે.', 'The email or password is wrong.');
    }
    failures.delete(key);
    const token = newSessionToken();
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashSession(token),
        expiresAt: new Date(Date.now() + getConfig().sessionMs),
      },
    });
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(getConfig().cookieSecure));
    await this.audit.append(this.prisma, {
      actorId: user.id,
      action: 'auth.login',
      entityType: 'session',
      entityId: session.id,
      summary: 'login',
    });
    return this.profile(toAuthUser(user, session.id));
  }

  async logout(user: AuthUser, res: Response) {
    await this.prisma.session.deleteMany({ where: { id: user.sessionId } });
    res.clearCookie(SESSION_COOKIE, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: getConfig().cookieSecure,
    });
    await this.audit.append(this.prisma, {
      actorId: user.id,
      action: 'auth.logout',
      entityType: 'session',
      entityId: user.sessionId,
      summary: 'logout',
    });
    return { ok: true };
  }

  profile(user: AuthUser) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      language: user.language,
      theme: user.theme,
      permissions: user.permissions,
    };
  }

  async updatePreferences(user: AuthUser, input: { language?: 'gu' | 'en'; theme?: 'light' | 'dark' }) {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        language: input.language,
        theme: input.theme,
      },
      include: userAccessInclude,
    });
    await this.audit.append(this.prisma, {
      actorId: user.id,
      action: 'preference.update',
      entityType: 'user',
      entityId: user.id,
      summary: `Preference updated: ${input.language ?? updated.language}, ${input.theme ?? updated.theme}`,
    });
    return this.profile(toAuthUser(updated, user.sessionId));
  }

  async changePassword(user: AuthUser, currentPassword: string, newPassword: string) {
    const row = await this.prisma.user.findUnique({ where: { id: user.id } });
    if (!row || !(await verifyPassword(currentPassword, row.passwordHash))) {
      throw new AppError(401, 'INVALID_LOGIN', 'હાલનો ગુપ્ત શબ્દ ખોટો છે.', 'The current password is wrong.');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(newPassword) },
    });
    await this.prisma.session.deleteMany({ where: { userId: user.id, id: { not: user.sessionId } } });
    await this.audit.append(this.prisma, {
      actorId: user.id,
      action: 'auth.password_change',
      entityType: 'user',
      entityId: user.id,
      summary: 'password changed',
    });
    return { ok: true };
  }
}
