import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('quality', () => {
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

  it('keeps inward and pre-export results independent and does not require a certificate', async () => {
    const admin = request.agent(app.getHttpServer());
    expect((await admin.post('/api/v1/auth/login').send({ email: DEV_USERS.admin, password: passwords.admin })).status).toBe(201);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const buyer = await admin.post('/api/v1/parties').send({ name: 'Buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const warehouse = await admin.post('/api/v1/warehouses').send({ name: 'Own shed', kind: 'OWN' });
    const receipt = await admin.post('/api/v1/stock/receipts').send({
      warehouseId: warehouse.body.id,
      productId: onion.id,
      unitId: unit.body.id,
      quantity: '4',
      note: 'arrived',
    });
    const inquiry = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: buyer.body.id,
      note: 'Need onions',
      lines: [{ productId: onion.id, quantity: '4', unitId: unit.body.id }],
    });
    const quote = await admin.post('/api/v1/quotations').send({
      inquiryId: inquiry.body.id,
      currencyCode: 'USD',
      note: 'Offer',
      lines: [{ productId: onion.id, quantity: '4', unitId: unit.body.id, price: '9.00' }],
      costs: [],
    });
    const proforma = await admin.post('/api/v1/proformas').send({ quotationId: quote.body.id });
    const term = await prisma.paymentTerm.findFirst({ where: { audience: 'BUYER', code: 'ADVANCE' } });
    const order = await admin.post('/api/v1/sales-orders').send({
      proformaId: proforma.body.id,
      incotermCode: 'FOB',
      paymentTermId: term?.id,
      currencyCode: 'USD',
      confirmationNote: 'yes',
      supplyPath: 'STOCK',
    });
    const shipment = await admin.post('/api/v1/shipments').send({ salesOrderId: order.body.id });
    expect(shipment.status).toBe(201);
    const failed = await admin.post('/api/v1/inspections').send({ stage: 'INWARD', result: 'FAIL', note: 'moisture', lotId: receipt.body.lotId });
    const passed = await admin.post('/api/v1/inspections').send({ stage: 'PRE_EXPORT', result: 'PASS', note: 'ready', shipmentId: shipment.body.id });
    expect(failed.body.coaRequired).toBe(false);
    expect(passed.body.coaRequired).toBe(false);
    expect(failed.body).not.toHaveProperty('coa');
    const again = await admin.post('/api/v1/inspections').send({ stage: 'INWARD', result: 'PASS', note: 'retest', lotId: receipt.body.lotId });
    expect(again.status).toBe(201);
    const listed = await admin.get('/api/v1/inspections');
    expect(listed.body.items).toHaveLength(3);
    expect(listed.body.items[0].result).toBe('FAIL');
    expect(listed.body.items[1].result).toBe('PASS');
    expect(listed.body.items[0].stage).not.toBe(listed.body.items[1].stage);
  });
});
