import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('reports', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await clearLoginFailures(prisma);
    await resetDatabase(prisma);
    await seed(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('reads posted journals, changes after reversal, and keeps stock free of rupees', async () => {
    const admin = request.agent(app.getHttpServer());
    const trade = request.agent(app.getHttpServer());
    expect((await admin.post('/api/v1/auth/login').send({ email: DEV_USERS.admin, password: passwords.admin })).status).toBe(201);
    expect((await trade.post('/api/v1/auth/login').send({ email: DEV_USERS.trade, password: passwords.trade })).status).toBe(201);
    const accounts = await admin.get('/api/v1/accounts');
    const cash = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'cash');
    const expense = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'expense');
    const receivable = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'receivable');
    const payable = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'payable');
    const draft = await admin.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'rent',
      lines: [
        { accountId: expense.id, debit: '100.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: cash.id, debit: '0.00', credit: '100.00', currencyCode: 'INR' },
      ],
    });
    const posted = await admin.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'report-post-1' });
    await admin.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'draft only',
      lines: [
        { accountId: receivable.id, debit: '9.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: payable.id, debit: '0.00', credit: '9.00', currencyCode: 'INR' },
      ],
    });
    const profit = await admin.get('/api/v1/reports/profit-loss');
    expect(profit.body).toEqual({ source: 'posted-journals', profit: 'POLICY_PENDING', income: '0.00', expense: '100.00' });
    expect(profit.body).not.toHaveProperty('profitAmount');
    const sheet = await admin.get('/api/v1/reports/balance-sheet');
    expect(sheet.body.profit).toBe('POLICY_PENDING');
    expect(sheet.body.asset).toBe('-100.00');
    const cashFlow = await admin.get('/api/v1/reports/cash-flow');
    expect(cashFlow.body).toMatchObject({ profit: 'POLICY_PENDING', cash: '-100.00', bank: '0.00' });
    expect((await admin.get('/api/v1/reports/receivables')).body.amount).toBe('0.00');
    expect((await admin.get('/api/v1/reports/payables')).body.amount).toBe('0.00');
    await admin.post(`/api/v1/journals/${posted.body.id}/reverse`).send({ reason: 'undo', idempotencyKey: 'report-reverse-1' });
    expect((await admin.get('/api/v1/reports/profit-loss')).body.expense).toBe('0.00');
    expect((await admin.get('/api/v1/reports/cash-flow')).body.cash).toBe('0.00');

    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const buyer = await admin.post('/api/v1/parties').send({ name: 'Buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const warehouse = await admin.post('/api/v1/warehouses').send({ name: 'Own shed', kind: 'OWN' });
    await admin.post('/api/v1/stock/receipts').send({
      warehouseId: warehouse.body.id,
      productId: onion.id,
      unitId: unit.body.id,
      quantity: '6',
      note: 'in',
    });
    const stock = await admin.get('/api/v1/reports/stock');
    expect(stock.body.valuation).toBe('POLICY_PENDING');
    expect(stock.body.items[0].quantity).toBe('6.000');
    expect(JSON.stringify(stock.body)).not.toMatch(/amount|price|rupee|INR/i);
    const inquiry = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: buyer.body.id,
      note: 'Need onions',
      lines: [{ productId: onion.id, quantity: '1', unitId: unit.body.id }],
    });
    const quote = await admin.post('/api/v1/quotations').send({
      inquiryId: inquiry.body.id,
      currencyCode: 'USD',
      marginAmount: '12.50',
      note: 'Offer',
      lines: [{ productId: onion.id, quantity: '1', unitId: unit.body.id, price: '4.00' }],
      costs: [],
    });
    const proforma = await admin.post('/api/v1/proformas').send({ quotationId: quote.body.id });
    const term = await prisma.paymentTerm.findFirst({ where: { audience: 'BUYER', code: 'LC' } });
    const order = await admin.post('/api/v1/sales-orders').send({
      proformaId: proforma.body.id,
      incotermCode: 'FOB',
      paymentTermId: term?.id,
      currencyCode: 'USD',
      confirmationNote: 'yes',
      supplyPath: 'STOCK',
    });
    const visible = await admin.get(`/api/v1/reports/orders/${order.body.id}`);
    const hidden = await trade.get(`/api/v1/reports/orders/${order.body.id}`);
    expect(visible.body.profit).toBe('POLICY_PENDING');
    expect(visible.body.marginAmount).toBe('12.50');
    expect(hidden.body.profit).toBe('POLICY_PENDING');
    expect(hidden.body.marginAmount).toBeNull();
    expect(hidden.body.profit).not.toBe(visible.body.marginAmount);
  });
});
