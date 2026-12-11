import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('purchase', () => {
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
    const password = email === DEV_USERS.trade ? passwords.trade : email === DEV_USERS.accounts ? passwords.accounts : passwords.admin;
    expect((await agent.post('/api/v1/auth/login').send({ email, password })).status).toBe(201);
    return agent;
  }

  it('keeps both purchase paths, one product, and draft bills off the ledger', async () => {
    const admin = await login(DEV_USERS.admin);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const both = await admin.post('/api/v1/parties').send({
      name: 'Farm Buyer',
      roles: ['BUYER', 'SUPPLIER'],
      buyerKind: 'IMPORTER',
      supplierSource: 'FARMER',
    });
    expect(both.status).toBe(201);
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const garlic = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Dehydrated Garlic');
    const term = await prisma.paymentTerm.findFirst({ where: { audience: 'SUPPLIER', code: 'AFTER_DELIVERY' } });
    const inquiry = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: both.body.id,
      note: 'Need onions',
      lines: [{ productId: onion.id, quantity: '5', unitId: unit.body.id }],
    });
    const quote = await admin.post('/api/v1/quotations').send({
      inquiryId: inquiry.body.id,
      currencyCode: 'USD',
      note: 'Offer',
      lines: [{ productId: onion.id, quantity: '5', unitId: unit.body.id, price: '10.00' }],
      costs: [],
    });
    const proforma = await admin.post('/api/v1/proformas').send({ quotationId: quote.body.id });
    const buyerTerm = await prisma.paymentTerm.findFirst({ where: { audience: 'BUYER', code: 'LC' } });
    const salesOrder = await admin.post('/api/v1/sales-orders').send({
      proformaId: proforma.body.id,
      incotermCode: 'FOB',
      paymentTermId: buyerTerm?.id,
      currencyCode: 'USD',
      confirmationNote: 'confirmed',
      supplyPath: 'PURCHASE',
    });
    expect(salesOrder.status).toBe(201);

    const need = await admin.post('/api/v1/purchase-needs').send({
      productId: onion.id,
      quantity: '5',
      unitId: unit.body.id,
      salesOrderId: salesOrder.body.id,
      note: 'Cover the order',
    });
    expect(need.status).toBe(201);
    const supplierQuote = await admin.post('/api/v1/supplier-quotes').send({
      supplierPartyId: both.body.id,
      productId: onion.id,
      unitId: unit.body.id,
      price: '8.00',
      currencyCode: 'INR',
      qualityNote: 'Good colour',
      paymentTermId: term?.id,
    });
    expect(supplierQuote.body.converted).toBeNull();
    const compared = await admin.get('/api/v1/supplier-quotes/compare').query({ productId: onion.id, unitId: unit.body.id });
    expect(compared.body.converted).toBeNull();
    expect(compared.body.items).toHaveLength(1);
    expect(compared.body.items[0].qualityNote).toBe('Good colour');

    const several = await admin.post('/api/v1/purchase-orders').send({
      path: 'STOCK',
      supplierPartyId: both.body.id,
      paymentTermId: term?.id,
      productId: onion.id,
      extraProductIds: [garlic.id],
      quantity: '2',
      unitId: unit.body.id,
      price: '8.00',
      currencyCode: 'INR',
      note: 'two products',
    });
    expect(several.status).toBe(409);
    expect(several.body.error.code).toBe('POLICY_PENDING');

    const unlinked = await admin.post('/api/v1/purchase-orders').send({
      path: 'BACK_TO_BACK',
      supplierPartyId: both.body.id,
      paymentTermId: term?.id,
      productId: onion.id,
      quantity: '2',
      unitId: unit.body.id,
      price: '8.00',
      currencyCode: 'INR',
      note: 'missing order',
    });
    expect(unlinked.status).toBe(409);

    const journalsBefore = await prisma.journal.count();
    const stock = await admin.post('/api/v1/purchase-orders').send({
      path: 'STOCK',
      supplierPartyId: both.body.id,
      paymentTermId: term?.id,
      productId: onion.id,
      quantity: '2',
      unitId: unit.body.id,
      price: '8.00',
      currencyCode: 'INR',
      note: 'for stock',
    });
    expect(stock.status).toBe(201);
    expect(stock.body.salesOrderId).toBeNull();
    expect(stock.body.taxCategory).toBeNull();
    expect(stock.body.taxRate).toBeNull();
    expect(stock.body.paymentTermCode).toBe('AFTER_DELIVERY');
    expect(stock.body.posted).toBe(false);

    const linked = await admin.post('/api/v1/purchase-orders').send({
      path: 'BACK_TO_BACK',
      salesOrderId: salesOrder.body.id,
      supplierPartyId: both.body.id,
      paymentTermId: term?.id,
      productId: onion.id,
      quantity: '5',
      unitId: unit.body.id,
      price: '8.00',
      currencyCode: 'INR',
      note: 'for the order',
    });
    expect(linked.status).toBe(201);
    expect(linked.body.salesOrderId).toBe(salesOrder.body.id);

    const bill = await admin.post('/api/v1/purchase-bills').send({ purchaseOrderId: linked.body.id, note: 'Bill draft' });
    expect(bill.body.status).toBe('DRAFT');
    expect(bill.body.journalId).toBeNull();
    const expense = await admin.post('/api/v1/purchase-expenses').send({
      purchaseBillId: bill.body.id,
      label: 'Unloading',
      amount: '100.00',
      currencyCode: 'INR',
      note: 'Separate expense',
    });
    expect(expense.body.journalId).toBeNull();
    expect(await prisma.journal.count()).toBe(journalsBefore);

    const accounts = await login(DEV_USERS.accounts);
    expect((await accounts.post('/api/v1/purchase-orders').send(stock.body)).status).toBe(403);
    const found = await admin.get('/api/v1/search').query({ q: salesOrder.body.number });
    expect(found.body.orders.map((item: { number: string }) => item.number)).toContain(salesOrder.body.number);
  });
});
