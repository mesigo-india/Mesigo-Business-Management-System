import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type RegistrationKind } from '@prisma/client';
import { REGISTRATION_KINDS, ROLE_CODES, type RoleCode } from '@mesigo/shared';
import { AuditService } from './audit.service';
import { getConfig } from './config';
import { decryptString, encryptString, hashPassword, maskSecret } from './crypto';
import { AppError } from './errors';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

function isUnique(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class FoundationService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async company(companyId: string) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new AppError(404, 'NOT_FOUND', 'કંપની મળી નથી.', 'Company was not found.');
    return {
      id: company.id,
      legalName: company.legalName,
      city: company.city,
      state: company.state,
      country: company.country,
      addressLine: company.addressLine,
      letterhead: 'PENDING',
    };
  }

  async updateCompany(
    user: AuthUser,
    input: { legalName?: string; city?: string; state?: string; country?: string; addressLine?: string | null },
  ) {
    const fields = Object.keys(input).filter((key) => input[key as keyof typeof input] !== undefined);
    const company = await this.prisma.company.update({ where: { id: user.companyId }, data: input });
    await this.audit.append(this.prisma, {
      actorId: user.id,
      action: 'company.update',
      entityType: 'company',
      entityId: company.id,
      summary: `Company updated: ${fields.join(', ') || 'none'}`,
    });
    return this.company(company.id);
  }

  async registrations(companyId: string) {
    const rows = await this.prisma.registration.findMany({
      where: { companyId },
      orderBy: { kind: 'asc' },
    });
    return { items: rows.map((row) => this.maskRegistration(row.kind, row.valueEnc)) };
  }

  async setRegistration(user: AuthUser, kind: string, value: string | null) {
    if (!REGISTRATION_KINDS.includes(kind as RegistrationKind)) {
      throw new AppError(404, 'NOT_FOUND', 'આ નોંધણી પ્રકાર નથી.', 'That registration type does not exist.');
    }
    const trimmed = value?.trim() ?? '';
    const valueEnc = trimmed ? encryptString(trimmed, getConfig().dataKey) : null;
    const saved = await this.prisma.registration.upsert({
      where: { companyId_kind: { companyId: user.companyId, kind: kind as RegistrationKind } },
      create: { companyId: user.companyId, kind: kind as RegistrationKind, valueEnc },
      update: { valueEnc },
    });
    await this.audit.append(this.prisma, {
      actorId: user.id,
      action: valueEnc ? 'registration.set' : 'registration.clear',
      entityType: 'registration',
      entityId: saved.id,
      summary: valueEnc ? `Registration ${kind} marked present` : `Registration ${kind} cleared`,
    });
    return this.maskRegistration(saved.kind, saved.valueEnc);
  }

  async users() {
    const rows = await this.prisma.user.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        language: true,
        theme: true,
        roles: { select: { role: { select: { code: true, nameGu: true, nameEn: true } } } },
      },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        active: row.active,
        language: row.language,
        theme: row.theme,
        roles: row.roles.map((link) => link.role),
      })),
    };
  }

  async createUser(actor: AuthUser, input: { name: string; email: string; password: string; roleCode: RoleCode }) {
    const role = await this.prisma.role.findUnique({ where: { code: input.roleCode } });
    if (!role) throw new AppError(400, 'VALIDATION', 'ભૂમિકા મળી નથી.', 'That role was not found.');
    try {
      const user = await this.prisma.user.create({
        data: {
          companyId: actor.companyId,
          name: input.name,
          email: input.email.toLowerCase(),
          passwordHash: await hashPassword(input.password),
          roles: { create: { roleId: role.id } },
        },
      });
      await this.audit.append(this.prisma, {
        actorId: actor.id,
        action: 'user.create',
        entityType: 'user',
        entityId: user.id,
        summary: `User created with role ${input.roleCode}`,
      });
      return { id: user.id, email: user.email, roleCode: input.roleCode };
    } catch (error) {
      if (isUnique(error)) {
        throw new AppError(409, 'DUPLICATE', 'આ ઇમેઇલ પહેલેથી છે.', 'That email is already used.');
      }
      throw error;
    }
  }

  async updateUser(actor: AuthUser, userId: string, input: { active?: boolean; roleCode?: RoleCode }) {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });
    if (!target || target.companyId !== actor.companyId) {
      throw new AppError(404, 'NOT_FOUND', 'વપરાશકર્તા મળ્યો નથી.', 'That user was not found.');
    }
    if (target.id === actor.id && input.active === false) {
      throw new AppError(409, 'SELF', 'તમે પોતાને નિષ્ક્રિય કરી શકતા નથી.', 'You cannot deactivate yourself.');
    }
    const nextActive = input.active ?? target.active;
    const nextRole = input.roleCode ?? target.roles[0]?.role.code;
    await this.assertLastAdmin(target.id, nextRole, nextActive);
    if (input.roleCode) {
      const role = await this.prisma.role.findUnique({ where: { code: input.roleCode } });
      if (!role) throw new AppError(400, 'VALIDATION', 'ભૂમિકા મળી નથી.', 'That role was not found.');
      await this.prisma.userRole.deleteMany({ where: { userId: target.id } });
      await this.prisma.userRole.create({ data: { userId: target.id, roleId: role.id } });
    }
    await this.prisma.user.update({ where: { id: target.id }, data: { active: nextActive } });
    if (input.active === false) await this.prisma.session.deleteMany({ where: { userId: target.id } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: nextActive ? 'user.update' : 'user.deactivate',
      entityType: 'user',
      entityId: target.id,
      summary: `User set active=${nextActive} role=${nextRole ?? 'none'}`,
    });
    return { id: target.id, active: nextActive, roleCode: nextRole ?? null };
  }

  async resetPassword(actor: AuthUser, id: string, password: string) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target || target.companyId !== actor.companyId) {
      throw new AppError(404, 'NOT_FOUND', 'વપરાશકર્તા મળ્યો નથી.', 'That user was not found.');
    }
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
    await this.prisma.session.deleteMany({ where: { userId: id } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'user.password_reset',
      entityType: 'user',
      entityId: id,
      summary: 'password reset',
    });
    return { id, reset: true };
  }

  async roles() {
    const rows = await this.prisma.role.findMany({
      orderBy: { code: 'asc' },
      include: { permissions: { include: { permission: true } } },
    });
    return {
      items: rows.map((role) => ({
        code: role.code,
        nameGu: role.nameGu,
        nameEn: role.nameEn,
        permissions: role.permissions.map((link) => link.permission.code).sort(),
      })),
      recommended: ROLE_CODES,
    };
  }

  async currencies() {
    const items = await this.prisma.currency.findMany({ orderBy: { code: 'asc' } });
    return { items, rateFormula: 'DISABLED' };
  }

  async createCurrency(actor: AuthUser, input: { code: string; nameGu: string; nameEn: string; minorUnits?: number }) {
    try {
      const currency = await this.prisma.currency.create({
        data: { ...input, minorUnits: input.minorUnits ?? 2 },
      });
      await this.audit.append(this.prisma, {
        actorId: actor.id,
        action: 'currency.create',
        entityType: 'currency',
        entityId: currency.code,
        summary: `Currency ${currency.code} added`,
      });
      return { ...currency, rateFormula: 'DISABLED' as const };
    } catch (error) {
      if (isUnique(error)) throw new AppError(409, 'DUPLICATE', 'આ ચલણ પહેલેથી છે.', 'That currency is already on the list.');
      throw error;
    }
  }

  async updateCurrency(actor: AuthUser, code: string, active: boolean) {
    if (code === 'INR' && !active) {
      throw new AppError(409, 'VALIDATION', 'INR યાદીમાં રહે છે.', 'INR stays on the list.');
    }
    const currency = await this.prisma.currency.findUnique({ where: { code } });
    if (!currency) throw new AppError(404, 'NOT_FOUND', 'ચલણ મળ્યું નથી.', 'That currency was not found.');
    const updated = await this.prisma.currency.update({ where: { code }, data: { active } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'currency.update',
      entityType: 'currency',
      entityId: code,
      summary: `Currency ${code} active=${active}`,
    });
    return updated;
  }

  async sequences() {
    const items = await this.prisma.numberSequence.findMany({ orderBy: { documentType: 'asc' } });
    return { items, legalNumbering: 'PENDING' };
  }

  async updateSequence(
    actor: AuthUser,
    documentType: string,
    input: { prefix?: string; padding?: number; nextNumber?: number },
  ) {
    const current = await this.prisma.numberSequence.findUnique({ where: { documentType } });
    if (!current) throw new AppError(404, 'NOT_FOUND', 'આ શ્રેણી નથી.', 'That series does not exist.');
    if (input.nextNumber !== undefined && input.nextNumber < current.nextNumber) {
      throw new AppError(400, 'VALIDATION', 'આગળનો નંબર ઘટાડી શકાતો નથી.', 'The next number cannot move backward.');
    }
    const updated = await this.prisma.numberSequence.update({ where: { documentType }, data: input });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'sequence.update',
      entityType: 'sequence',
      entityId: current.id,
      summary: `Sequence ${documentType} updated`,
    });
    return { ...updated, legalNumbering: 'PENDING' as const };
  }

  marginGate() {
    return { status: 'POLICY_PENDING' as const, amount: null };
  }

  private maskRegistration(kind: RegistrationKind, valueEnc: string | null) {
    if (!valueEnc) return { kind, present: false, masked: null };
    try {
      return { kind, present: true, masked: maskSecret(decryptString(valueEnc, getConfig().dataKey)) };
    } catch {
      return { kind, present: true, masked: '••••' };
    }
  }

  private async assertLastAdmin(userId: string, nextRole: string | undefined, active: boolean) {
    const roles = await this.prisma.userRole.findMany({ where: { userId }, include: { role: true } });
    if (!roles.some((link) => link.role.code === 'admin')) return;
    if (active && (nextRole === undefined || nextRole === 'admin')) return;
    const others = await this.prisma.user.count({
      where: { active: true, id: { not: userId }, roles: { some: { role: { code: 'admin' } } } },
    });
    if (others === 0) {
      throw new AppError(409, 'LAST_ADMIN', 'છેલ્લા સંચાલકને કાઢી શકાય નહીં.', 'The last administrator cannot be removed.');
    }
  }
}
