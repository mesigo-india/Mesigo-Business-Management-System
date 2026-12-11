import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type JournalKind, type JournalStatus } from '@prisma/client';
import {
  JOURNAL_KIND_POLICY,
  POSTING_POLICY_KEYS,
  type PostingPolicyKey,
} from '@mesigo/shared';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { assertOneSide, moneyText, parseMoney } from './money';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

type LineInput = {
  accountId: string;
  debit: string;
  credit: string;
  currencyCode: string;
  fxCaptureId?: string | null;
};

const journalInclude = {
  lines: { include: { account: true, fxCapture: true } },
  period: true,
  reversalOf: { select: { id: true, number: true } },
  reversedBy: { select: { id: true, number: true, idempotencyKey: true } },
} satisfies Prisma.JournalInclude;

type JournalRow = Prisma.JournalGetPayload<{ include: typeof journalInclude }>;

@Injectable()
export class AccountingService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async accounts(companyId: string) {
    const items = await this.prisma.account.findMany({
      where: { companyId },
      orderBy: [{ group: 'asc' }, { nameEn: 'asc' }],
    });
    return {
      items: items.map((account) => ({
        id: account.id,
        group: account.group,
        nameGu: account.nameGu,
        nameEn: account.nameEn,
        code: account.code,
        reportTag: account.reportTag,
        active: account.active,
      })),
      accountCodes: 'PENDING' as const,
    };
  }

  async createAccount(actor: AuthUser, input: { group: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE'; nameGu: string; nameEn: string }) {
    const account = await this.prisma.account.create({
      data: { companyId: actor.companyId, group: input.group, nameGu: input.nameGu, nameEn: input.nameEn, code: null },
    });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'account.create',
      entityType: 'account',
      entityId: account.id,
      summary: `Account created in group ${account.group}`,
    });
    return { id: account.id, group: account.group, nameGu: account.nameGu, nameEn: account.nameEn, code: null };
  }

  async periods(companyId: string) {
    const items = await this.prisma.fiscalPeriod.findMany({ where: { companyId } });
    return { items, financialYear: 'PENDING' as const };
  }

  async createPeriod() {
    throw new AppError(
      409,
      'POLICY_PENDING',
      'નાણાકીય વર્ષ મંજૂર નથી. નવો સમયગાળો બનતો નથી.',
      'The financial year is not approved. A new period is not created.',
    );
  }

  async closePeriod(actor: AuthUser, id: string) {
    const period = await this.prisma.fiscalPeriod.findFirst({ where: { id, companyId: actor.companyId } });
    if (!period) throw new AppError(404, 'NOT_FOUND', 'સમયગાળો મળ્યો નથી.', 'That period was not found.');
    const updated = await this.prisma.fiscalPeriod.update({ where: { id }, data: { closed: true } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'period.close',
      entityType: 'period',
      entityId: id,
      summary: 'Unassigned period closed. This is not a financial year.',
    });
    return { id: updated.id, closed: updated.closed, fyApproved: updated.fyApproved, financialYear: 'PENDING' as const };
  }

  async journals(companyId: string, page: number, pageSize: number) {
    const where = { period: { companyId } };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.journal.count({ where }),
      this.prisma.journal.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: journalInclude,
      }),
    ]);
    return { page, pageSize, total, items: rows.map((row) => this.present(row)) };
  }

  async journal(companyId: string, id: string) {
    const row = await this.requireJournal(companyId, id);
    return this.present(row);
  }

  async createJournal(
    actor: AuthUser,
    input: { kind: JournalKind; memo: string; taxChoice?: 'LUT_WITHOUT_IGST' | 'IGST_PAYABLE' | 'TDS' | null; lines: LineInput[] },
  ) {
    const period = await this.requirePeriod(actor.companyId);
    if (period.closed) {
      throw new AppError(409, 'PERIOD_CLOSED', 'આ સમયગાળો બંધ છે.', 'This period is closed.');
    }
    this.assertTaxChoice(input.kind, input.taxChoice ?? null);
    const lines = await this.prepareLines(actor.companyId, input.lines);
    const created = await this.prisma.journal.create({
      data: {
        kind: input.kind,
        memo: input.memo,
        taxChoice: input.kind === 'TAX' ? input.taxChoice ?? null : null,
        periodId: period.id,
        lines: { create: lines },
      },
    });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'journal.create',
      entityType: 'journal',
      entityId: created.id,
      summary: `Draft ${input.kind} journal saved`,
    });
    return this.journal(actor.companyId, created.id);
  }

  async updateJournal(
    actor: AuthUser,
    id: string,
    input: { memo?: string; taxChoice?: 'LUT_WITHOUT_IGST' | 'IGST_PAYABLE' | 'TDS' | null; lines?: LineInput[] },
  ) {
    const current = await this.requireJournal(actor.companyId, id);
    this.assertDraft(current.status);
    if (current.period.closed) throw new AppError(409, 'PERIOD_CLOSED', 'આ સમયગાળો બંધ છે.', 'This period is closed.');
    const nextTax = input.taxChoice === undefined ? current.taxChoice : input.taxChoice;
    this.assertTaxChoice(current.kind, nextTax);
    const lines = input.lines ? await this.prepareLines(actor.companyId, input.lines) : null;
    await this.prisma.$transaction(async (tx) => {
      if (lines) {
        await tx.journalLine.deleteMany({ where: { journalId: id } });
        await tx.journalLine.createMany({ data: lines.map((line) => ({ ...line, journalId: id })) });
      }
      await tx.journal.update({
        where: { id },
        data: { memo: input.memo, taxChoice: current.kind === 'TAX' ? nextTax : null },
      });
      await this.audit.append(tx, {
        actorId: actor.id,
        action: 'journal.update',
        entityType: 'journal',
        entityId: id,
        summary: 'Draft journal updated',
      });
    });
    return this.journal(actor.companyId, id);
  }

  async deleteDraft(actor: AuthUser, id: string) {
    const current = await this.requireJournal(actor.companyId, id);
    this.assertDraft(current.status);
    await this.prisma.journal.delete({ where: { id } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'journal.delete',
      entityType: 'journal',
      entityId: id,
      summary: 'Draft journal deleted',
    });
    return { ok: true };
  }

  async post(actor: AuthUser, id: string, idempotencyKey: string) {
    const postedId = await this.prisma.$transaction(async (tx) => {
      const existingKey = await tx.journal.findUnique({ where: { idempotencyKey } });
      if (existingKey && existingKey.id !== id) {
        throw new AppError(409, 'IDEMPOTENCY', 'આ ચાવી બીજી નોંધ સાથે વપરાયેલ છે.', 'This key was already used for another journal.');
      }
      const journal = await tx.journal.findFirst({ where: { id, period: { companyId: actor.companyId } }, include: journalInclude });
      if (!journal) throw new AppError(404, 'NOT_FOUND', 'રોજમેળ મળ્યો નથી.', 'That journal was not found.');
      if (journal.status === 'POSTED') {
        if (journal.idempotencyKey === idempotencyKey) return journal.id;
        throw new AppError(409, 'ALREADY_POSTED', 'આ રોજમેળ પહેલેથી પોસ્ટ થયેલ છે.', 'This journal is already posted.');
      }
      if (journal.period.closed) throw new AppError(409, 'PERIOD_CLOSED', 'આ સમયગાળો બંધ છે.', 'This period is closed.');
      const policy = this.policyFor(journal.kind, journal.taxChoice);
      if (policy) this.pending(policy);
      this.assertBalanced(journal.lines);
      const number = await this.allocate(tx, 'journal');
      const updated = await tx.journal.updateMany({
        where: { id, status: 'DRAFT' },
        data: { status: 'POSTED', postedAt: new Date(), number, idempotencyKey },
      });
      if (updated.count !== 1) {
        throw new AppError(409, 'ALREADY_POSTED', 'આ રોજમેળ પહેલેથી પોસ્ટ થયેલ છે.', 'This journal is already posted.');
      }
      await this.audit.append(tx, {
        actorId: actor.id,
        action: 'journal.post',
        entityType: 'journal',
        entityId: id,
        summary: `Posted journal ${number}`,
      });
      return id;
    });
    return this.journal(actor.companyId, postedId);
  }

  async reverse(actor: AuthUser, id: string, reason: string, idempotencyKey: string) {
    const reversalId = await this.prisma.$transaction(async (tx) => {
      const existingKey = await tx.journal.findUnique({ where: { idempotencyKey } });
      if (existingKey) {
        if (existingKey.reversalOfId === id) {
          const owned = await tx.journal.findFirst({ where: { id: existingKey.id, period: { companyId: actor.companyId } } });
          if (owned) return owned.id;
        }
        throw new AppError(409, 'IDEMPOTENCY', 'આ ચાવી બીજી નોંધ સાથે વપરાયેલ છે.', 'This key was already used for another journal.');
      }
      const original = await tx.journal.findFirst({ where: { id, period: { companyId: actor.companyId } }, include: journalInclude });
      if (!original) throw new AppError(404, 'NOT_FOUND', 'રોજમેળ મળ્યો નથી.', 'That journal was not found.');
      if (original.status !== 'POSTED') {
        throw new AppError(409, 'NOT_POSTED', 'ફક્ત પોસ્ટ થયેલ રોજમેળ ઉલટાવાય.', 'Only a posted journal can be reversed.');
      }
      if (original.kind !== 'MANUAL') this.pending(this.policyFor(original.kind, original.taxChoice) ?? 'GST');
      if (original.reversedBy) throw new AppError(409, 'ALREADY_REVERSED', 'આ રોજમેળની ઉલટી નોંધ પહેલેથી છે.', 'This journal already has a reversal.');
      if (original.period.closed) throw new AppError(409, 'PERIOD_CLOSED', 'આ સમયગાળો બંધ છે.', 'This period is closed.');
      const created = await tx.journal.create({
        data: {
          kind: 'MANUAL',
          memo: `REV ${reason}`.slice(0, 500),
          periodId: original.periodId,
          reversalOfId: original.id,
          lines: {
            create: original.lines.map((line) => ({
              accountId: line.accountId,
              debit: line.credit,
              credit: line.debit,
              currencyCode: line.currencyCode,
              fxCaptureId: line.fxCaptureId,
            })),
          },
        },
      });
      const number = await this.allocate(tx, 'journal');
      await tx.journal.update({
        where: { id: created.id },
        data: { status: 'POSTED', postedAt: new Date(), number, idempotencyKey },
      });
      await this.audit.append(tx, {
        actorId: actor.id,
        action: 'journal.reverse',
        entityType: 'journal',
        entityId: created.id,
        summary: `Reversed ${original.number ?? original.id}: ${reason}`.slice(0, 500),
      });
      return created.id;
    });
    return this.journal(actor.companyId, reversalId);
  }

  async trialBalance(companyId: string) {
    const accounts = await this.prisma.account.findMany({ where: { companyId, active: true }, orderBy: { nameEn: 'asc' } });
    const sums = await this.prisma.journalLine.groupBy({
      by: ['accountId'],
      where: { journal: { status: 'POSTED', period: { companyId } } },
      _sum: { debit: true, credit: true },
    });
    const byAccount = new Map(sums.map((row) => [row.accountId, row]));
    const items = accounts.map((account) => {
      const sum = byAccount.get(account.id);
      const debit = sum?._sum.debit ?? new Prisma.Decimal(0);
      const credit = sum?._sum.credit ?? new Prisma.Decimal(0);
      return {
        accountId: account.id,
        nameGu: account.nameGu,
        nameEn: account.nameEn,
        group: account.group,
        reportTag: account.reportTag,
        debit: moneyText(debit),
        credit: moneyText(credit),
        netDebit: moneyText(debit.minus(credit)),
      };
    });
    return { source: 'posted-journals' as const, valuation: 'DISABLED' as const, profit: 'PENDING' as const, items };
  }

  async fxCaptures() {
    const rows = await this.prisma.fxCapture.findMany({ orderBy: { enteredAt: 'desc' }, take: 100 });
    return {
      formula: 'DISABLED' as const,
      items: rows.map((row) => ({
        id: row.id,
        currencyCode: row.currencyCode,
        rate: row.rate.toFixed(8),
        sourceName: row.sourceName,
        capturedAt: row.capturedAt.toISOString(),
        enteredAt: row.enteredAt.toISOString(),
      })),
    };
  }

  async createFxCapture(actor: AuthUser, input: { currencyCode: string; rate: string; sourceName: string; capturedAt: string }) {
    if (input.currencyCode === 'INR') {
      throw new AppError(400, 'VALIDATION', 'INR માટે દર નોંધાતો નથી. તફાવતની નીતિ બાકી છે.', 'A rate is not recorded for INR. Difference policy is pending.');
    }
    const currency = await this.prisma.currency.findUnique({ where: { code: input.currencyCode } });
    if (!currency?.active) throw new AppError(400, 'VALIDATION', 'ચલણ યાદીમાં નથી.', 'That currency is not on the list.');
    const rate = new Prisma.Decimal(input.rate);
    if (rate.lte(0)) throw new AppError(400, 'VALIDATION', 'દર શૂન્યથી વધુ હોવો જોઈએ.', 'The rate must be greater than zero.');
    const capturedAt = new Date(input.capturedAt);
    if (Number.isNaN(capturedAt.getTime())) throw new AppError(400, 'VALIDATION', 'સમય સ્પષ્ટ નથી.', 'The time is not valid.');
    const before = await this.prisma.journal.count();
    const saved = await this.prisma.fxCapture.create({
      data: { currencyCode: input.currencyCode, rate, sourceName: input.sourceName, capturedAt, enteredById: actor.id },
    });
    const after = await this.prisma.journal.count();
    if (after !== before) throw new AppError(500, 'INTERNAL', 'દરની નોંધે રોજમેળ બનાવ્યો.', 'A rate note must not create a journal.');
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'fx.capture',
      entityType: 'fxCapture',
      entityId: saved.id,
      summary: `Human rate recorded for ${saved.currencyCode}. No difference posted.`,
    });
    return { id: saved.id, formula: 'DISABLED' as const, differencePosting: 'DISABLED' as const };
  }

  async bankLines(companyId: string) {
    const rows = await this.prisma.bankLine.findMany({
      where: { account: { companyId } },
      orderBy: { bookedOn: 'desc' },
      include: { journalLine: true },
    });
    return {
      cashBalance: 'LEDGER_ONLY' as const,
      items: rows.map((row) => this.presentBank(row)),
    };
  }

  async createBankLine(
    actor: AuthUser,
    input: { accountId: string; bookedOn: string; description: string; amount: string; currencyCode: string },
  ) {
    const account = await this.prisma.account.findFirst({ where: { id: input.accountId, companyId: actor.companyId } });
    if (!account || account.group !== 'ASSET') {
      throw new AppError(400, 'VALIDATION', 'બેંક લાઇન મિલકત ખાતા પર જ.', 'A bank line belongs on an asset account.');
    }
    const currency = await this.prisma.currency.findUnique({ where: { code: input.currencyCode } });
    if (!currency?.active) throw new AppError(400, 'VALIDATION', 'ચલણ યાદીમાં નથી.', 'That currency is not on the list.');
    const saved = await this.prisma.bankLine.create({
      data: {
        accountId: account.id,
        bookedOn: new Date(`${input.bookedOn}T00:00:00.000Z`),
        description: input.description,
        amount: parseMoney(input.amount.startsWith('-') ? input.amount.slice(1) : input.amount).mul(input.amount.startsWith('-') ? -1 : 1),
        currencyCode: input.currencyCode,
      },
    });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'bank.create',
      entityType: 'bankLine',
      entityId: saved.id,
      summary: 'Bank statement line saved. No cash balance stored.',
    });
    return this.presentBank({ ...saved, journalLine: null });
  }

  async linkBankLine(actor: AuthUser, id: string, journalLineId: string) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.journal.count();
      const bank = await tx.bankLine.findFirst({ where: { id, account: { companyId: actor.companyId } }, include: { journalLine: true } });
      if (!bank) throw new AppError(404, 'NOT_FOUND', 'બેંક લાઇન મળી નથી.', 'That bank line was not found.');
      if (bank.journalLineId) throw new AppError(409, 'ALREADY_LINKED', 'આ લાઇન પહેલેથી જોડાયેલ છે.', 'This statement line is already linked.');
      const line = await tx.journalLine.findUnique({ where: { id: journalLineId }, include: { journal: true } });
      if (!line || line.journal.status !== 'POSTED') {
        throw new AppError(400, 'VALIDATION', 'પોસ્ટ થયેલ લાઇન પસંદ કરો.', 'Choose a posted journal line.');
      }
      if (line.accountId !== bank.accountId) throw new AppError(400, 'VALIDATION', 'ખાતું મળતું નથી.', 'The account does not match.');
      if (line.currencyCode !== bank.currencyCode) this.pending('FX');
      const taken = await tx.bankLine.findUnique({ where: { journalLineId } });
      if (taken) throw new AppError(409, 'ALREADY_LINKED', 'આ રોજમેળ લાઇન પહેલેથી જોડાયેલ છે.', 'That journal line is already linked.');
      const updated = await tx.bankLine.update({ where: { id }, data: { journalLineId }, include: { journalLine: true } });
      if ((await tx.journal.count()) !== before) {
        throw new AppError(500, 'INTERNAL', 'મેળવણીએ રોજમેળ બનાવ્યો.', 'Reconciliation must not create a journal.');
      }
      await this.audit.append(tx, {
        actorId: actor.id,
        action: 'bank.link',
        entityType: 'bankLine',
        entityId: id,
        summary: 'Bank line linked. Difference not posted.',
      });
      return this.presentBank(updated);
    });
  }

  async unlinkBankLine(actor: AuthUser, id: string) {
    const bank = await this.prisma.bankLine.findFirst({ where: { id, account: { companyId: actor.companyId } } });
    if (!bank) throw new AppError(404, 'NOT_FOUND', 'બેંક લાઇન મળી નથી.', 'That bank line was not found.');
    const updated = await this.prisma.bankLine.update({ where: { id }, data: { journalLineId: null }, include: { journalLine: true } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'bank.unlink',
      entityType: 'bankLine',
      entityId: id,
      summary: 'Bank line unlinked. Journal unchanged.',
    });
    return this.presentBank(updated);
  }

  async policies() {
    const items = await this.prisma.postingPolicy.findMany({ orderBy: { key: 'asc' } });
    return { items, canApprove: false };
  }

  blockPosting(policyKey: string) {
    if (!POSTING_POLICY_KEYS.includes(policyKey as PostingPolicyKey)) {
      throw new AppError(404, 'NOT_FOUND', 'આ પોસ્ટિંગ નથી.', 'That posting does not exist.');
    }
    this.pending(policyKey as PostingPolicyKey);
  }

  private pending(policy: PostingPolicyKey): never {
    throw new AppError(409, 'POLICY_PENDING', 'આ પોસ્ટિંગ બંધ છે. નીતિ હજુ મંજૂર નથી.', `Posting for ${policy} is disabled until that policy is approved.`);
  }

  private policyFor(kind: JournalKind, taxChoice: string | null): PostingPolicyKey | null {
    if (kind === 'MANUAL') return null;
    if (kind === 'TAX') return taxChoice === 'TDS' ? 'TDS' : 'GST';
    return JOURNAL_KIND_POLICY[kind] ?? 'GST';
  }

  private assertTaxChoice(kind: JournalKind, taxChoice: string | null) {
    if (kind === 'TAX' && !taxChoice) {
      throw new AppError(400, 'VALIDATION', 'નિકાસ GST અથવા TDSનું નામ પસંદ કરો. દર નથી.', 'Choose an export GST name or TDS. There is no rate.');
    }
    if (kind !== 'TAX' && taxChoice) {
      throw new AppError(400, 'VALIDATION', 'કરનું નામ ફક્ત કરની કાચી નોંધ પર.', 'A tax name belongs only on a tax draft.');
    }
  }

  private assertDraft(status: JournalStatus) {
    if (status !== 'DRAFT') {
      throw new AppError(409, 'IMMUTABLE', 'પોસ્ટ થયેલ રોજમેળ બદલાતો નથી.', 'A posted journal cannot be changed.');
    }
  }

  private assertBalanced(lines: Array<{ debit: Prisma.Decimal; credit: Prisma.Decimal; currencyCode: string }>) {
    const currencies = new Set(lines.map((line) => line.currencyCode));
    if (currencies.size !== 1) this.pending('FX');
    let debit = new Prisma.Decimal(0);
    let credit = new Prisma.Decimal(0);
    for (const line of lines) {
      debit = debit.plus(line.debit);
      credit = credit.plus(line.credit);
    }
    if (!debit.equals(credit) || debit.lte(0)) {
      throw new AppError(409, 'UNBALANCED', 'ડેબિટ અને ક્રેડિટ બરાબર નથી. પોસ્ટ અટક્યું.', 'Debit and credit are not equal. Posting stopped.');
    }
  }

  private async prepareLines(companyId: string, lines: LineInput[]) {
    const accounts = await this.prisma.account.findMany({
      where: { companyId, active: true, id: { in: [...new Set(lines.map((line) => line.accountId))] } },
    });
    if (accounts.length !== new Set(lines.map((line) => line.accountId)).size) {
      throw new AppError(400, 'VALIDATION', 'ખાતું મળ્યું નથી.', 'An account was not found.');
    }
    const currencies = await this.prisma.currency.findMany({ where: { active: true } });
    const codes = new Set(currencies.map((currency) => currency.code));
    const prepared = [];
    for (const line of lines) {
      if (!codes.has(line.currencyCode)) throw new AppError(400, 'VALIDATION', 'ચલણ યાદીમાં નથી.', 'That currency is not on the list.');
      const debit = parseMoney(line.debit);
      const credit = parseMoney(line.credit);
      assertOneSide(debit, credit);
      if (line.fxCaptureId) {
        const capture = await this.prisma.fxCapture.findUnique({ where: { id: line.fxCaptureId } });
        if (!capture || capture.currencyCode !== line.currencyCode) {
          throw new AppError(400, 'VALIDATION', 'દરની નોંધ આ ચલણની નથી.', 'That rate note is not for this currency.');
        }
      }
      prepared.push({
        accountId: line.accountId,
        debit,
        credit,
        currencyCode: line.currencyCode,
        fxCaptureId: line.fxCaptureId ?? null,
      });
    }
    return prepared;
  }

  private async requirePeriod(companyId: string) {
    const period = await this.prisma.fiscalPeriod.findFirst({ where: { companyId } });
    if (!period) throw new AppError(409, 'PERIOD', 'સમયગાળો મળ્યો નથી.', 'No period is open.');
    return period;
  }

  private async requireJournal(companyId: string, id: string) {
    const row = await this.prisma.journal.findFirst({ where: { id, period: { companyId } }, include: journalInclude });
    if (!row) throw new AppError(404, 'NOT_FOUND', 'રોજમેળ મળ્યો નથી.', 'That journal was not found.');
    return row;
  }

  private async allocate(tx: Prisma.TransactionClient, documentType: string) {
    const rows = await tx.$queryRaw<Array<{ prefix: string; nextNumber: number; padding: number }>>`
      SELECT prefix, "nextNumber", padding FROM "NumberSequence" WHERE "documentType" = ${documentType} FOR UPDATE
    `;
    const row = rows[0];
    if (!row) throw new AppError(500, 'INTERNAL', 'ક્રમ મળ્યો નથી.', 'The number series is missing.');
    const nextNumber = Number(row.nextNumber);
    await tx.numberSequence.update({ where: { documentType }, data: { nextNumber: nextNumber + 1 } });
    return `${row.prefix}${String(nextNumber).padStart(Number(row.padding), '0')}`;
  }

  private present(row: JournalRow) {
    const debit = row.lines.reduce((sum, line) => sum.plus(line.debit), new Prisma.Decimal(0));
    const credit = row.lines.reduce((sum, line) => sum.plus(line.credit), new Prisma.Decimal(0));
    return {
      id: row.id,
      number: row.number,
      kind: row.kind,
      status: row.status,
      memo: row.memo,
      taxChoice: row.taxChoice,
      taxRate: null,
      postedAt: row.postedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      period: { id: row.period.id, label: row.period.label, closed: row.period.closed, fyApproved: row.period.fyApproved },
      reversalOf: row.reversalOf,
      reversedBy: row.reversedBy ? { id: row.reversedBy.id, number: row.reversedBy.number } : null,
      debitTotal: moneyText(debit),
      creditTotal: moneyText(credit),
      lines: row.lines.map((line) => ({
        id: line.id,
        accountId: line.accountId,
        accountNameGu: line.account.nameGu,
        accountNameEn: line.account.nameEn,
        debit: moneyText(line.debit),
        credit: moneyText(line.credit),
        currencyCode: line.currencyCode,
        fxCaptureId: line.fxCaptureId,
        fxRate: line.fxCapture ? line.fxCapture.rate.toFixed(8) : null,
      })),
    };
  }

  private presentBank(row: {
    id: string;
    accountId: string;
    bookedOn: Date;
    description: string;
    amount: Prisma.Decimal;
    currencyCode: string;
    journalLineId: string | null;
    journalLine: { debit: Prisma.Decimal; credit: Prisma.Decimal } | null;
  }) {
    const amountsMatch = row.journalLine
      ? row.amount.equals(row.journalLine.debit) || row.amount.equals(row.journalLine.credit)
      : false;
    return {
      id: row.id,
      accountId: row.accountId,
      bookedOn: row.bookedOn.toISOString().slice(0, 10),
      description: row.description,
      amount: moneyText(row.amount),
      currencyCode: row.currencyCode,
      journalLineId: row.journalLineId,
      amountsMatch,
      differencePosting: 'DISABLED' as const,
    };
  }
}
