import { inflateRawSync, inflateSync } from 'node:zlib';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

function pdfText(body: Buffer) {
  const raw = body.toString('latin1');
  const parts = [raw];
  const pattern = /stream\r?\n([\s\S]*?)endstream/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw))) {
    const chunk = Buffer.from(match[1], 'latin1');
    try {
      parts.push(inflateSync(chunk).toString('latin1'));
    } catch {
      try {
        parts.push(inflateRawSync(chunk).toString('latin1'));
      } catch {
        parts.push('');
      }
    }
  }
  return parts.join('\n');
}

describe('documents', () => {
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

  it('freezes a checklist, keeps an old list still, and embeds a Gujarati font', async () => {
    const admin = request.agent(app.getHttpServer());
    expect((await admin.post('/api/v1/auth/login').send({ email: DEV_USERS.admin, password: passwords.admin })).status).toBe(201);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const buyer = await admin.post('/api/v1/parties').send({ name: 'Buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const countries = await admin.get('/api/v1/countries');
    const uae = countries.body.items.find((item: { nameEn: string }) => item.nameEn === 'United Arab Emirates');
    const germany = countries.body.items.find((item: { nameEn: string }) => item.nameEn === 'Germany');
    const term = await prisma.paymentTerm.findFirst({ where: { audience: 'BUYER', code: 'LC' } });

    async function ship(destinationCountryId: string) {
      const inquiry = await admin.post('/api/v1/inquiries').send({
        buyerPartyId: buyer.body.id,
        destinationCountryId,
        note: 'Need onions',
        lines: [{ productId: onion.id, quantity: '1', unitId: unit.body.id }],
      });
      const quote = await admin.post('/api/v1/quotations').send({
        inquiryId: inquiry.body.id,
        currencyCode: 'USD',
        note: 'Offer',
        lines: [{ productId: onion.id, quantity: '1', unitId: unit.body.id, price: '4.00' }],
        costs: [],
      });
      const proforma = await admin.post('/api/v1/proformas').send({ quotationId: quote.body.id });
      const order = await admin.post('/api/v1/sales-orders').send({
        proformaId: proforma.body.id,
        incotermCode: 'FOB',
        paymentTermId: term?.id,
        currencyCode: 'USD',
        confirmationNote: 'yes',
        supplyPath: 'STOCK',
      });
      return admin.post('/api/v1/shipments').send({ salesOrderId: order.body.id });
    }

    const first = await ship(uae.id);
    const empty = await admin.get(`/api/v1/shipments/${first.body.id}/checklist`);
    expect(empty.body.items).toEqual([]);
    await admin.post('/api/v1/document-rules').send({ name: 'Phytosanitary', productId: onion.id, countryId: uae.id, required: true });
    const germanRule = await admin.post('/api/v1/document-rules').send({ name: 'Health', productId: onion.id, countryId: germany.id, required: true });
    const stillEmpty = await admin.get(`/api/v1/shipments/${first.body.id}/checklist`);
    expect(stillEmpty.body.items).toEqual([]);
    const second = await ship(germany.id);
    const german = await admin.get(`/api/v1/shipments/${second.body.id}/checklist`);
    expect(german.body.items.map((item: { name: string }) => item.name)).toEqual(['Health']);
    await admin.patch(`/api/v1/document-rules/${germanRule.body.id}`).send({ name: 'Health revised' });
    const frozen = await admin.get(`/api/v1/shipments/${second.body.id}/checklist`);
    expect(frozen.body.items[0].name).toBe('Health');
    const added = await admin.post(`/api/v1/shipments/${second.body.id}/checklist`).send({ name: 'Packing list', required: false });
    const marked = await admin.post(`/api/v1/checklist-lines/${added.body.id}/not-needed`).send({});
    expect(marked.body.state).toBe('NOT_NEEDED');
    const removed = await admin.post(`/api/v1/checklist-lines/${frozen.body.items[0].id}/remove`).send({});
    expect(removed.body.state).toBe('REMOVED');
    const uploaded = await admin.post(`/api/v1/checklist-lines/${added.body.id}/files`).send({ filename: 'note.txt', contentBase64: Buffer.from('hello').toString('base64') });
    expect(uploaded.body.originalName).toBe('note.txt');
    const audits = await prisma.auditEvent.findMany({ where: { entityId: added.body.id } });
    expect(audits.map((row) => row.action)).toEqual(expect.arrayContaining(['checklist.add', 'checklist.not_needed']));

    const preview = await admin.get(`/api/v1/shipments/${second.body.id}/preview.pdf`).buffer(true).parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
    const text = pdfText(preview.body as Buffer);
    expect(preview.headers['content-type']).toContain('application/pdf');
    expect(text).toContain('NotoSans-Regular');
    expect(text).toContain('NotoSansGujarati-Regular');
    expect(text).toContain('<0aae>');
    expect(text).not.toContain('27AAAAA0000A1Z5');
    const shown = await admin.get(`/api/v1/shipments/${second.body.id}/checklist`);
    expect(shown.body.items.find((item: { name: string }) => item.name === 'Health').state).toBe('REMOVED');
    expect(shown.body.items.find((item: { name: string }) => item.name === 'Packing list').state).toBe('NOT_NEEDED');
  });
});
