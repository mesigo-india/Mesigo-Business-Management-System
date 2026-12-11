import type { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertMesigoDatabase, journalCreateSchema, POSTING_POLICY_KEYS } from '@mesigo/shared';
import { clearLoginFailures } from '../src/auth.service';
import { sessionCookieOptions as cookieOptions } from '../src/config';
import { createApp } from '../src/create-app';
import { logBuffer } from '../src/logger';
import { companyProfileLines } from '../src/pdf';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();
const sentinel = 'DUMMY-PAN-NOT-REAL-77';

describe('mesigo foundation and accounting kernel', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    logBuffer.length = 0;
    clearLoginFailures();
    await resetDatabase(prisma);
    await seed(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  function server() {
    return app.getHttpServer();
  }

  async function login(email: string, password = passwords.admin) {
    const agent = request.agent(server());
    const response = await agent.post('/api/v1/auth/login').send({ email, password });
    expect(response.status).toBe(201);
    return agent;
  }

  it('keeps a login limit in the database and lets an admin reset a password', async () => {
    const trade = await prisma.user.findUnique({ where: { email: DEV_USERS.trade } });
    const admin = await login(DEV_USERS.admin);
    const next = 'Mesigo-Dev-Trade-2';
    const reset = await admin.post(`/api/v1/users/${trade?.id}/password`).send({ password: next });
    expect(reset.status).toBe(201);
    expect(JSON.stringify(reset.body)).not.toContain(next);
    const audit = await prisma.auditEvent.findFirst({ where: { action: 'user.password_reset' } });
    expect(audit?.summary).toBe('password reset');
    expect(audit?.summary).not.toContain(next);
    const oldLogin = await request(server()).post('/api/v1/auth/login').send({ email: DEV_USERS.trade, password: passwords.trade });
    expect(oldLogin.status).toBe(401);
    await prisma.loginThrottle.deleteMany();
    const fresh = await login(DEV_USERS.trade, next);
    expect((await fresh.get('/api/v1/auth/me')).status).toBe(200);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const failed = await request(server()).post('/api/v1/auth/login').send({ email: DEV_USERS.trade, password: 'wrong-password' });
      expect(failed.status).toBe(401);
    }
    const limited = await request(server()).post('/api/v1/auth/login').send({ email: DEV_USERS.trade, password: next });
    expect(limited.status).toBe(429);
    const row = await prisma.loginThrottle.findFirst();
    expect(row?.count).toBeGreaterThanOrEqual(8);
    expect(row?.keyHash).not.toContain('@');
  });

  it('refuses databases that are not dedicated to MESIGO', () => {
    expect(assertMesigoDatabase('postgresql://mesigo:x@127.0.0.1:5432/mesigo_test')).toBe('mesigo_test');
    expect(() => assertMesigoDatabase('postgresql://mesigo:x@127.0.0.1:5432/n8n')).toThrow(/MESIGO/);
    expect(() => assertMesigoDatabase('postgresql://mesigo:x@127.0.0.1:5432/abson')).toThrow(/MESIGO/);
  });

  it('sets an httpOnly session cookie and does not return the token', async () => {
    const response = await request(server()).post('/api/v1/auth/login').send({
      email: DEV_USERS.admin,
      password: passwords.admin,
    });
    expect(response.status).toBe(201);
    const cookie = String(response.headers['set-cookie']?.[0] ?? '');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).not.toMatch(/Secure/i);
    expect(response.body.token).toBeUndefined();
    expect(response.body.password).toBeUndefined();
    expect(cookieOptions(true).secure).toBe(true);
    expect(cookieOptions(true).httpOnly).toBe(true);
  });

  it('keeps registration values out of responses, audits, and logs', async () => {
    const admin = await login(DEV_USERS.admin);
    const saved = await admin.put('/api/v1/registrations/PAN').send({ value: sentinel });
    expect(saved.status).toBe(200);
    expect(JSON.stringify(saved.body)).not.toContain(sentinel);
    expect(saved.body.present).toBe(true);
    expect(saved.body.masked).toBe('••••77');
    const listed = await admin.get('/api/v1/registrations');
    expect(JSON.stringify(listed.body)).not.toContain(sentinel);
    const audits = await prisma.auditEvent.findMany();
    expect(audits.some((row) => row.summary.includes('PAN'))).toBe(true);
    expect(JSON.stringify(audits)).not.toContain(sentinel);
    expect(logBuffer.join('\n')).not.toContain(sentinel);
    const stored = await prisma.registration.findFirst({ where: { kind: 'PAN' } });
    expect(stored?.valueEnc).toBeTruthy();
    expect(stored?.valueEnc).not.toContain(sentinel);
  });

  it('blocks registration values and margin without permission', async () => {
    const trade = await login(DEV_USERS.trade, passwords.trade);
    expect((await trade.get('/api/v1/registrations')).status).toBe(403);
    expect((await trade.get('/api/v1/commercial/margin')).status).toBe(403);
    const admin = await login(DEV_USERS.admin);
    const margin = await admin.get('/api/v1/commercial/margin');
    expect(margin.body).toEqual({ status: 'POLICY_PENDING', amount: null });
    const me = await trade.get('/api/v1/auth/me');
    expect(me.body.permissions).not.toContain('margin.read');
  });

  it('works while every registration value is empty', async () => {
    const admin = await login(DEV_USERS.admin);
    const company = await admin.get('/api/v1/company');
    expect(company.status).toBe(200);
    expect(company.body.legalName).toBe('MESIGO INDIA PRIVATE LIMITED');
    const registrations = await admin.get('/api/v1/registrations');
    expect(registrations.body.items.every((item: { present: boolean }) => item.present === false)).toBe(true);
  });

  it('stores language and theme, and adds a currency without a rate', async () => {
    const admin = await login(DEV_USERS.admin);
    const prefs = await admin.patch('/api/v1/auth/preferences').send({ language: 'en', theme: 'dark' });
    expect(prefs.body.language).toBe('en');
    expect(prefs.body.theme).toBe('dark');
    const created = await admin.post('/api/v1/currencies').send({ code: 'GBP', nameGu: 'બ્રિટિશ પાઉન્ડ', nameEn: 'British pound' });
    expect(created.status).toBe(201);
    expect(created.body.rateFormula).toBe('DISABLED');
    const list = await admin.get('/api/v1/currencies');
    expect(list.body.items.map((item: { code: string }) => item.code)).toEqual(expect.arrayContaining(['INR', 'USD', 'EUR', 'AED', 'GBP']));
    const columns = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'Currency' AND column_name ILIKE '%rate%'
    `;
    expect(columns).toEqual([]);
    const rejected = await admin.post('/api/v1/currencies').send({ code: 'CHF', nameGu: 'ફ્રાંક', nameEn: 'Franc', rate: '1' });
    expect(rejected.status).toBe(400);
  });

  it('prints an English company profile without registration numbers', async () => {
    const admin = await login(DEV_USERS.admin);
    await admin.put('/api/v1/registrations/GSTIN').send({ value: sentinel });
    const lines = companyProfileLines({
      legalName: 'MESIGO INDIA PRIVATE LIMITED',
      city: 'Ahmedabad',
      state: 'Gujarat',
      country: 'India',
    });
    expect(lines.join('\n')).toContain('Customer document, English');
    expect(lines.join('\n')).not.toContain(sentinel);
    const pdf = await admin.get('/api/v1/company/profile.pdf');
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(String(pdf.body)).not.toContain(sentinel);
  });

  it('posts a balanced manual journal, rejects imbalance, and keeps the original on reversal', async () => {
    const accountsUser = await login(DEV_USERS.accounts, passwords.accounts);
    const accounts = await accountsUser.get('/api/v1/accounts');
    const cash = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'cash');
    const expense = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'expense');
    const draft = await accountsUser.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'dummy rent',
      lines: [
        { accountId: expense.id, debit: '100.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: cash.id, debit: '0.00', credit: '80.00', currencyCode: 'INR' },
      ],
    });
    expect(draft.status).toBe(201);
    const unbalanced = await accountsUser.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'post-unbalanced-1' });
    expect(unbalanced.status).toBe(409);
    expect(unbalanced.body.error.code).toBe('UNBALANCED');
    const fixed = await accountsUser.patch(`/api/v1/journals/${draft.body.id}`).send({
      lines: [
        { accountId: expense.id, debit: '100.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: cash.id, debit: '0.00', credit: '100.00', currencyCode: 'INR' },
      ],
    });
    expect(fixed.status).toBe(200);
    const posted = await accountsUser.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'post-balanced-1' });
    expect(posted.status).toBe(201);
    expect(posted.body.status).toBe('POSTED');
    expect(posted.body.number).toBe('JR-0001');
    const again = await accountsUser.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'post-balanced-1' });
    expect(again.status).toBe(201);
    expect(again.body.id).toBe(posted.body.id);
    const edited = await accountsUser.patch(`/api/v1/journals/${draft.body.id}`).send({ memo: 'changed' });
    expect(edited.status).toBe(409);
    const removed = await accountsUser.delete(`/api/v1/journals/${draft.body.id}`);
    expect(removed.status).toBe(409);
    await expect(prisma.journal.update({ where: { id: posted.body.id }, data: { memo: 'db' } })).rejects.toThrow(/posted journal/);
    const reversed = await accountsUser.post(`/api/v1/journals/${posted.body.id}/reverse`).send({
      reason: 'wrong amount',
      idempotencyKey: 'reverse-balanced-1',
    });
    expect(reversed.status).toBe(201);
    expect(reversed.body.reversalOf.id).toBe(posted.body.id);
    expect(reversed.body.lines.find((line: { accountId: string }) => line.accountId === expense.id).credit).toBe('100.00');
    const original = await prisma.journal.findUnique({ where: { id: posted.body.id } });
    expect(original?.memo).toBe('dummy rent');
    expect(original?.status).toBe('POSTED');
    const twice = await accountsUser.post(`/api/v1/journals/${posted.body.id}/reverse`).send({
      reason: 'again',
      idempotencyKey: 'reverse-balanced-2',
    });
    expect(twice.status).toBe(409);
  });

  it('keeps unapproved posting disabled and does not invent a rate or a tax column', async () => {
    const accountsUser = await login(DEV_USERS.accounts, passwords.accounts);
    for (const key of POSTING_POLICY_KEYS) {
      const response = await accountsUser.post(`/api/v1/posting/${key}`).send({});
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('POLICY_PENDING');
    }
    const accounts = await accountsUser.get('/api/v1/accounts');
    const cash = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'cash');
    const sales = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'sales');
    const taxDraft = await accountsUser.post('/api/v1/journals').send({
      kind: 'TAX',
      memo: 'export tax name only',
      taxChoice: 'LUT_WITHOUT_IGST',
      lines: [
        { accountId: cash.id, debit: '10.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: sales.id, debit: '0.00', credit: '10.00', currencyCode: 'INR' },
      ],
    });
    expect(taxDraft.status).toBe(201);
    expect(taxDraft.body.taxRate).toBeNull();
    const taxPost = await accountsUser.post(`/api/v1/journals/${taxDraft.body.id}/post`).send({ idempotencyKey: 'tax-post-1' });
    expect(taxPost.status).toBe(409);
    expect(taxPost.body.error.code).toBe('POLICY_PENDING');
    const withRate = journalCreateSchema.safeParse({
      kind: 'MANUAL',
      memo: 'no',
      taxRate: '18',
      lines: [],
    });
    expect(withRate.success).toBe(false);
    const rateColumns = await prisma.$queryRaw<Array<{ table_name: string; column_name: string }>>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name ILIKE '%rate%'
    `;
    expect(rateColumns.map((column) => `${column.table_name}.${column.column_name}`)).toEqual(['FxCapture.rate']);
    await expect(
      prisma.postingPolicy.update({ where: { key: 'GST' }, data: { approved: true } }),
    ).rejects.toThrow(/not approved/);
    await expect(prisma.account.update({ where: { id: cash.id }, data: { code: '1000' } })).rejects.toThrow(/account code/);
    const year = await accountsUser.post('/api/v1/periods').send({});
    expect(year.status).toBe(409);
    const fx = await accountsUser.post('/api/v1/fx-captures').send({
      currencyCode: 'USD',
      rate: '83.25000000',
      sourceName: 'desk note',
      capturedAt: '2026-12-11T09:00:00.000Z',
    });
    expect(fx.status).toBe(201);
    expect(fx.body.differencePosting).toBe('DISABLED');
    expect(await prisma.journal.count()).toBe(1);
  });

  it('reads the trial balance from posted journals only', async () => {
    const accountsUser = await login(DEV_USERS.accounts, passwords.accounts);
    const accounts = await accountsUser.get('/api/v1/accounts');
    const cash = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'cash');
    const expense = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'expense');
    const draft = await accountsUser.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'posted cash',
      lines: [
        { accountId: expense.id, debit: '25.50', credit: '0', currencyCode: 'INR' },
        { accountId: cash.id, debit: '0', credit: '25.50', currencyCode: 'INR' },
      ],
    });
    await accountsUser.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'tb-post-1' });
    await accountsUser.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'still draft',
      lines: [
        { accountId: expense.id, debit: '9.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: cash.id, debit: '0.00', credit: '9.00', currencyCode: 'INR' },
      ],
    });
    const ledger = await accountsUser.get('/api/v1/ledger/trial-balance');
    expect(ledger.body.valuation).toBe('DISABLED');
    expect(ledger.body.profit).toBe('PENDING');
    const expenseRow = ledger.body.items.find((item: { accountId: string }) => item.accountId === expense.id);
    expect(expenseRow.debit).toBe('25.50');
    const trade = await login(DEV_USERS.trade, passwords.trade);
    expect((await trade.get('/api/v1/ledger/trial-balance')).status).toBe(403);
    expect((await trade.post('/api/v1/journals').send({ kind: 'MANUAL', memo: 'no', lines: [] })).status).toBe(403);
  });

  it('links a bank line without creating a second cash balance', async () => {
    const accountsUser = await login(DEV_USERS.accounts, passwords.accounts);
    const accounts = await accountsUser.get('/api/v1/accounts');
    const bank = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'bank');
    const expense = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'expense');
    const draft = await accountsUser.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'bank payment',
      lines: [
        { accountId: expense.id, debit: '40.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: bank.id, debit: '0.00', credit: '40.00', currencyCode: 'INR' },
      ],
    });
    const posted = await accountsUser.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'bank-post-1' });
    const creditLine = posted.body.lines.find((line: { accountId: string }) => line.accountId === bank.id);
    const statement = await accountsUser.post('/api/v1/bank-lines').send({
      accountId: bank.id,
      bookedOn: '2026-12-11',
      description: 'dummy bank row',
      amount: '40.00',
      currencyCode: 'INR',
    });
    expect(statement.body.differencePosting).toBe('DISABLED');
    const before = await prisma.journal.count();
    const linked = await accountsUser.post(`/api/v1/bank-lines/${statement.body.id}/link`).send({ journalLineId: creditLine.id });
    expect(linked.status).toBe(201);
    expect(linked.body.amountsMatch).toBe(true);
    expect(await prisma.journal.count()).toBe(before);
    const ledger = await accountsUser.get('/api/v1/ledger/trial-balance');
    const bankRow = ledger.body.items.find((item: { accountId: string }) => item.accountId === bank.id);
    expect(bankRow.credit).toBe('40.00');
  });

  it('rejects a closed period and redacts logger secrets', async () => {
    const { logger } = await import('../src/logger');
    logger.info({ password: 'super-secret-password', value: sentinel }, 'probe');
    expect(logBuffer.join('\n')).not.toContain('super-secret-password');
    expect(logBuffer.join('\n')).not.toContain(sentinel);
    expect(logBuffer.join('\n')).toContain('[redacted]');
    const accountsUser = await login(DEV_USERS.accounts, passwords.accounts);
    const period = await accountsUser.get('/api/v1/periods');
    expect(period.body.financialYear).toBe('PENDING');
    const closed = await accountsUser.post(`/api/v1/periods/${period.body.items[0].id}/close`).send({});
    expect(closed.status).toBe(201);
    const accounts = await accountsUser.get('/api/v1/accounts');
    const cash = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'cash');
    const expense = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'expense');
    const draft = await accountsUser.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'too late',
      lines: [
        { accountId: expense.id, debit: '1.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: cash.id, debit: '0.00', credit: '1.00', currencyCode: 'INR' },
      ],
    });
    expect(draft.status).toBe(409);
    expect(draft.body.error.code).toBe('PERIOD_CLOSED');
    expect(new Prisma.Decimal('1.00').equals('1')).toBe(true);
  });
});
