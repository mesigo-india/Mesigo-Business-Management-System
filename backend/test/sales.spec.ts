import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('sales', () => {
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

  async function login(email: string) {
    const agent = request.agent(app.getHttpServer());
    const password = email === DEV_USERS.trade ? passwords.trade : passwords.admin;
    expect((await agent.post('/api/v1/auth/login').send({ email, password })).status).toBe(201);
    return agent;
  }

  it('keeps margin off the profit line, skips no step, and does not convert a rate', async () => {
    const admin = await login(DEV_USERS.admin);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const buyer = await admin.post('/api/v1/parties').send({ name: 'Gulf Buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
    const supplier = await admin.post('/api/v1/parties').send({ name: 'Farm', roles: ['SUPPLIER'], supplierSource: 'FARMER' });
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const inquiry = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: buyer.body.id,
      note: 'Need onions',
      lines: [{ productId: onion.id, quantity: '10', unitId: unit.body.id }],
    });
    expect(inquiry.status).toBe(201);
    const rules = await admin.get(`/api/v1/inquiries/${inquiry.body.id}/rules`);
    expect(rules.body).toEqual({ evaluated: false, items: [] });
    const detail = await admin.get(`/api/v1/inquiries/${inquiry.body.id}`);
    const comparison = await admin.post('/api/v1/comparisons').send({
      inquiryLineId: detail.body.lines[0].id,
      supplierPartyId: supplier.body.id,
      price: '40.00',
      currencyCode: 'USD',
    });
    expect(comparison.body.converted).toBeNull();
    const quote = await admin.post('/api/v1/quotations').send({
      inquiryId: inquiry.body.id,
      currencyCode: 'USD',
      marginAmount: '12.50',
      note: 'Offer',
      lines: [{ productId: onion.id, quantity: '10', unitId: unit.body.id, price: '55.00' }],
      costs: [{ label: 'Freight', amount: '5.00' }],
    });
    expect(quote.status).toBe(201);
    expect(quote.body.marginAmount).toBe('12.50');
    expect(quote.body.profit).toBe('POLICY_PENDING');
    expect(quote.body.rateApplied).toBeNull();
    const trade = await login(DEV_USERS.trade);
    const hidden = await trade.get(`/api/v1/quotations/${quote.body.id}`);
    expect(hidden.body.marginAmount).toBeNull();
    expect(hidden.body.profit).toBe('POLICY_PENDING');
    const skipped = await admin.post('/api/v1/sales-orders').send({
      proformaId: inquiry.body.id,
      incotermCode: 'FOB',
      paymentTermId: 'missing',
      currencyCode: 'USD',
      confirmationNote: 'skip',
      supplyPath: 'BOTH',
    });
    expect(skipped.status).toBe(409);
    const proforma = await admin.post('/api/v1/proformas').send({ quotationId: quote.body.id });
    const term = await prisma.paymentTerm.findFirst({ where: { audience: 'BUYER', code: 'LC' } });
    const journalsBefore = await prisma.journal.count();
    for (const supplyPath of ['STOCK', 'BOTH'] as const) {
      const order = await admin.post('/api/v1/sales-orders').send({
        proformaId: proforma.body.id,
        incotermCode: 'CIF',
        paymentTermId: term?.id,
        currencyCode: 'EUR',
        confirmationNote: supplyPath,
        supplyPath,
      });
      expect(order.status).toBe(201);
      expect(order.body.rateApplied).toBeNull();
      expect(order.body.ledgerPosted).toBe(false);
    }
    expect(await prisma.journal.count()).toBe(journalsBefore);
  });
});
