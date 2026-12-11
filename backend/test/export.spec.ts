import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('export', () => {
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

  it('stores a GST name without a rate and does not infer it from a foreign buyer', async () => {
    const admin = request.agent(app.getHttpServer());
    expect((await admin.post('/api/v1/auth/login').send({ email: DEV_USERS.admin, password: passwords.admin })).status).toBe(201);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const buyer = await admin.post('/api/v1/parties').send({ name: 'Gulf Buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
    const partner = await admin.post('/api/v1/parties').send({ name: 'Partner Exporter', roles: ['BUYER'], buyerKind: 'DISTRIBUTOR' });
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const countries = await admin.get('/api/v1/countries');
    const uae = countries.body.items.find((item: { nameEn: string }) => item.nameEn === 'United Arab Emirates');
    const inquiry = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: buyer.body.id,
      destinationCountryId: uae.id,
      note: 'Need onions',
      lines: [{ productId: onion.id, quantity: '2', unitId: unit.body.id }],
    });
    const quote = await admin.post('/api/v1/quotations').send({
      inquiryId: inquiry.body.id,
      currencyCode: 'USD',
      note: 'Offer',
      lines: [{ productId: onion.id, quantity: '2', unitId: unit.body.id, price: '6.00' }],
      costs: [],
    });
    const proforma = await admin.post('/api/v1/proformas').send({ quotationId: quote.body.id });
    const term = await prisma.paymentTerm.findFirst({ where: { audience: 'BUYER', code: 'LC' } });
    const order = await admin.post('/api/v1/sales-orders').send({
      proformaId: proforma.body.id,
      incotermCode: 'CIF',
      paymentTermId: term?.id,
      currencyCode: 'USD',
      confirmationNote: 'yes',
      supplyPath: 'STOCK',
    });
    const shipment = await admin.post('/api/v1/shipments').send({ salesOrderId: order.body.id });
    expect(shipment.body.exporter.kind).toBe('MESIGO');
    expect(shipment.body.incotermCode).toBe('CIF');
    expect(shipment.body.gstChoice).toBeNull();
    expect(shipment.body.gstRate).toBeNull();
    expect(shipment.body.gstAmount).toBeNull();
    expect(shipment.body.inferredFromBuyer).toBe(false);
    const journalsBefore = await prisma.journal.count();
    for (const gstChoice of ['LUT_WITHOUT_IGST', 'IGST_PAYABLE'] as const) {
      const saved = await admin.patch(`/api/v1/shipments/${shipment.body.id}`).send({ exporterPartyId: null, gstChoice });
      expect(saved.body.gstChoice).toBe(gstChoice);
      expect(saved.body.gstRate).toBeNull();
      expect(saved.body.gstAmount).toBeNull();
      expect(saved.body.exporter.kind).toBe('MESIGO');
    }
    const special = await admin.patch(`/api/v1/shipments/${shipment.body.id}`).send({ exporterPartyId: partner.body.id, gstChoice: 'IGST_PAYABLE' });
    expect(special.body.exporter).toMatchObject({ kind: 'PARTY', name: 'Partner Exporter' });
    const posted = await admin.post(`/api/v1/shipments/${shipment.body.id}/post`).send({});
    expect(posted.status).toBe(409);
    expect(posted.body.error.code).toBe('POLICY_PENDING');
    expect(await prisma.journal.count()).toBe(journalsBefore);
  });
});
