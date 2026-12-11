import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('logistics', () => {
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

  it('stores costs and tracking without a second ledger balance', async () => {
    const admin = request.agent(app.getHttpServer());
    expect((await admin.post('/api/v1/auth/login').send({ email: DEV_USERS.admin, password: passwords.admin })).status).toBe(201);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const buyer = await admin.post('/api/v1/parties').send({ name: 'Buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
    const forwarder = await admin.post('/api/v1/parties').send({ name: 'Forwarder', roles: ['FORWARDER'] });
    const cha = await admin.post('/api/v1/parties').send({ name: 'CHA', roles: ['CHA'] });
    const line = await admin.post('/api/v1/parties').send({ name: 'Line', roles: ['SHIPPING_LINE'] });
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const inquiry = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: buyer.body.id,
      note: 'Need onions',
      lines: [{ productId: onion.id, quantity: '1', unitId: unit.body.id }],
    });
    const quote = await admin.post('/api/v1/quotations').send({
      inquiryId: inquiry.body.id,
      currencyCode: 'USD',
      note: 'Offer',
      lines: [{ productId: onion.id, quantity: '1', unitId: unit.body.id, price: '3.00' }],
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
    const shipment = await admin.post('/api/v1/shipments').send({ salesOrderId: order.body.id });
    const job = await admin.post('/api/v1/logistics').send({
      shipmentId: shipment.body.id,
      forwarderPartyId: forwarder.body.id,
      chaPartyId: cha.body.id,
      shippingLinePartyId: line.body.id,
      containerNumber: 'MSCU1234567',
    });
    expect(job.status).toBe(201);
    const unnamed = await admin.post(`/api/v1/logistics/${job.body.id}/costs`).send({ kind: 'OTHER', amount: '10.00', currencyCode: 'USD' });
    expect(unnamed.status).toBe(400);
    expect((await admin.post(`/api/v1/logistics/${job.body.id}/costs`).send({ kind: 'FREIGHT', amount: '80.00', currencyCode: 'USD' })).status).toBe(201);
    expect((await admin.post(`/api/v1/logistics/${job.body.id}/costs`).send({ kind: 'OTHER', otherName: 'Seal', amount: '5.00', currencyCode: 'INR' })).status).toBe(201);
    const tracked = await admin.post(`/api/v1/logistics/${job.body.id}/tracking`).send({ note: 'Loaded', happenedOn: '2026-12-11' });
    expect(tracked.body.checklistLineId).toBeNull();
    const checklist = await admin.get(`/api/v1/shipments/${shipment.body.id}/checklist`);
    expect(checklist.body.items).toEqual([]);
    const journalsBefore = await prisma.journal.count();
    const first = await admin.post(`/api/v1/logistics/${job.body.id}/post`).send({ idempotencyKey: 'logistics-post-1' });
    const second = await admin.post(`/api/v1/logistics/${job.body.id}/post`).send({ idempotencyKey: 'logistics-post-1' });
    expect(first.status).toBe(409);
    expect(second.status).toBe(409);
    expect(first.body.error.code).toBe('POLICY_PENDING');
    expect(await prisma.logisticsPost.count()).toBe(1);
    expect((await prisma.logisticsPost.findFirst())?.journalId).toBeNull();
    expect(await prisma.journal.count()).toBe(journalsBefore);
  });
});
