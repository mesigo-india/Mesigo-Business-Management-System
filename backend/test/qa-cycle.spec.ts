import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { hashPassword } from '../src/crypto';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('qa cycle', () => {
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

  async function login(email: string, password: string) {
    const agent = request.agent(app.getHttpServer());
    const response = await agent.post('/api/v1/auth/login').send({ email, password });
    expect(response.status).toBe(201);
    return agent;
  }

  async function otherAdmin() {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'admin' } });
    const company = await prisma.company.create({
      data: { legalName: 'Other Trading', city: 'Surat', state: 'Gujarat', country: 'India' },
    });
    await prisma.user.create({
      data: {
        companyId: company.id,
        name: 'Other admin',
        email: 'other@mesigo.test',
        passwordHash: await hashPassword('Other-Dev-Pass-1'),
        language: 'en',
        theme: 'light',
        roles: { create: { roleId: role.id } },
      },
    });
    return { company, agent: await login('other@mesigo.test', 'Other-Dev-Pass-1') };
  }

  it('keeps another company out of conversations, rules, stock, inquiries, and audit', async () => {
    const admin = await login(DEV_USERS.admin, passwords.admin);
    const other = await otherAdmin();
    const party = await admin.post('/api/v1/parties').send({ name: 'Secret buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
    await admin.post('/api/v1/conversations').send({ partyId: party.body.id, note: 'private note' });
    const leaked = await other.agent.get(`/api/v1/conversations/${party.body.id}`);
    expect.soft(leaked.status, 'conversation').toBe(404);

    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const countries = await admin.get('/api/v1/countries');
    const uae = countries.body.items.find((item: { nameEn: string }) => item.nameEn === 'United Arab Emirates');
    await admin.post('/api/v1/destination-rules').send({ productId: onion.id, countryId: uae.id, note: 'secret rule' });
    const rules = await other.agent.get('/api/v1/destination-rules');
    expect.soft(rules.body.items.map((item: { note: string | null }) => item.note), 'rules').not.toContain('secret rule');

    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const warehouse = await admin.post('/api/v1/warehouses').send({ name: 'Own shed', kind: 'OWN' });
    const receipt = await admin.post('/api/v1/stock/receipts').send({
      warehouseId: warehouse.body.id,
      productId: onion.id,
      unitId: unit.body.id,
      quantity: '4',
      note: 'ours',
    });
    const otherUnit = await other.agent.post('/api/v1/units').send({ name: 'kg' });
    const otherProduct = await other.agent.post('/api/v1/products').send({ nameEn: 'Other onion', nameGu: 'બીજું' });
    const otherWarehouse = await other.agent.post('/api/v1/warehouses').send({ name: 'Other shed', kind: 'OWN' });
    const otherReceipt = await other.agent.post('/api/v1/stock/receipts').send({
      warehouseId: otherWarehouse.body.id,
      productId: otherProduct.body.id,
      unitId: otherUnit.body.id,
      quantity: '3',
      note: 'theirs',
    });
    const crossed = await other.agent.post('/api/v1/stock/transfers').send({
      lotId: otherReceipt.body.lotId,
      fromWarehouseId: otherWarehouse.body.id,
      toWarehouseId: warehouse.body.id,
      quantity: '1',
      note: 'into their shed',
    });
    expect.soft(crossed.status, 'transfer').toBe(404);
    const foreignIssue = await admin.post('/api/v1/stock/issues').send({
      lotId: receipt.body.lotId,
      warehouseId: otherWarehouse.body.id,
      quantity: '1',
      note: 'wrong shed',
    });
    expect.soft(foreignIssue.status, 'issue').toBe(404);
    const foreignReserve = await admin.post('/api/v1/stock/reservations').send({
      lotId: receipt.body.lotId,
      warehouseId: otherWarehouse.body.id,
      quantity: '1',
      note: 'wrong shed',
    });
    expect.soft(foreignReserve.status, 'reserve').toBe(404);

    const buyer = await admin.post('/api/v1/parties').send({ name: 'Home buyer', roles: ['BUYER'], buyerKind: 'WHOLESALER' });
    const foreignLine = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: buyer.body.id,
      note: 'using their product',
      lines: [{ productId: otherProduct.body.id, quantity: '1', unitId: unit.body.id }],
    });
    expect.soft(foreignLine.status, 'inquiry product').toBe(404);
    const foreignUnit = await admin.post('/api/v1/inquiries').send({
      buyerPartyId: buyer.body.id,
      note: 'using their unit',
      lines: [{ productId: onion.id, quantity: '1', unitId: otherUnit.body.id }],
    });
    expect.soft(foreignUnit.status, 'inquiry unit').toBe(404);
    const need = await admin.post('/api/v1/purchase-needs').send({
      productId: otherProduct.body.id,
      quantity: '1',
      unitId: unit.body.id,
      note: 'their product',
    });
    expect.soft(need.status, 'purchase need').toBe(404);
    const supplier = await admin.post('/api/v1/parties').send({ name: 'Home supplier', roles: ['SUPPLIER'], supplierSource: 'FARMER' });
    const supplierTerm = await prisma.paymentTerm.findFirst({ where: { audience: 'SUPPLIER', code: 'CREDIT' } });
    const quote = await admin.post('/api/v1/supplier-quotes').send({
      supplierPartyId: supplier.body.id,
      productId: otherProduct.body.id,
      unitId: unit.body.id,
      price: '1.00',
      currencyCode: 'INR',
      qualityNote: 'looks fine',
      paymentTermId: supplierTerm?.id,
    });
    expect.soft(quote.status, 'supplier quote').toBe(404);
    const foreignReceipt = await admin.post('/api/v1/stock/receipts').send({
      warehouseId: warehouse.body.id,
      productId: otherProduct.body.id,
      unitId: unit.body.id,
      quantity: '1',
      note: 'their goods',
    });
    expect.soft(foreignReceipt.status, 'receipt product').toBe(404);
    const foreignRule = await admin.post('/api/v1/document-rules').send({
      name: 'Their paper',
      productId: otherProduct.body.id,
      required: true,
    });
    expect.soft(foreignRule.status, 'document rule').toBe(404);

    const audit = await admin.get('/api/v1/audit');
    expect.soft(JSON.stringify(audit.body), 'audit email').not.toContain('other@mesigo.test');

    const accounts = await admin.get('/api/v1/accounts');
    const cash = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'cash');
    const capital = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'capital');
    const draft = await admin.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'qa isolation post',
      lines: [
        { accountId: cash.id, debit: '5.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: capital.id, debit: '0.00', credit: '5.00', currencyCode: 'INR' },
      ],
    });
    const posted = await admin.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'qa-isolation-post' });
    expect(posted.status).toBe(201);
    const reversed = await admin.post(`/api/v1/journals/${posted.body.id}/reverse`).send({ reason: 'qa check', idempotencyKey: 'qa-isolation-rev' });
    expect(reversed.status).toBe(201);
    const replay = await other.agent.post(`/api/v1/journals/${posted.body.id}/reverse`).send({ reason: 'qa check', idempotencyKey: 'qa-isolation-rev' });
    expect.soft(replay.status, 'foreign reversal replay').toBe(409);
    expect.soft(JSON.stringify(replay.body), 'foreign reversal body').not.toContain('qa isolation post');
  });

  it('rejects a path in an upload name, a bad origin, and a missing session', async () => {
    const admin = await login(DEV_USERS.admin, passwords.admin);
    expect((await request(app.getHttpServer()).get('/api/v1/parties')).status).toBe(401);
    const badOrigin = await admin.post('/api/v1/units').set('Origin', 'https://evil.example').send({ name: 'bag' });
    expect(badOrigin.status).toBe(403);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const buyer = await admin.post('/api/v1/parties').send({ name: 'Buyer', roles: ['BUYER'], buyerKind: 'IMPORTER' });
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
      lines: [{ productId: onion.id, quantity: '1', unitId: unit.body.id, price: '2.00' }],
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
    const line = await admin.post(`/api/v1/shipments/${shipment.body.id}/checklist`).send({ name: 'Note', required: false });
    const upload = await admin.post(`/api/v1/checklist-lines/${line.body.id}/files`).send({
      filename: '../secret.txt',
      contentBase64: Buffer.from('no').toString('base64'),
    });
    expect(upload.status).toBe(400);
  });

  it('restores a missing role grant when seed runs again', async () => {
    const sales = await prisma.permission.findUniqueOrThrow({ where: { code: 'sales.read' } });
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'admin' } });
    await prisma.rolePermission.delete({ where: { roleId_permissionId: { roleId: adminRole.id, permissionId: sales.id } } });
    await seed(prisma);
    const restored = await prisma.rolePermission.findUnique({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId: sales.id } },
    });
    expect(restored).not.toBeNull();
  });

  it('answers a product list quickly and keeps a posted journal balanced', async () => {
    const admin = await login(DEV_USERS.admin, passwords.admin);
    const started = Date.now();
    const products = await admin.get('/api/v1/products');
    const elapsed = Date.now() - started;
    expect(products.status).toBe(200);
    expect(elapsed).toBeLessThan(1000);
    console.log(`qa product list ${elapsed}ms`);
    const accounts = await admin.get('/api/v1/accounts');
    const cash = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'cash');
    const expense = accounts.body.items.find((item: { reportTag: string }) => item.reportTag === 'expense');
    const draft = await admin.post('/api/v1/journals').send({
      kind: 'MANUAL',
      memo: 'qa balance',
      lines: [
        { accountId: expense.id, debit: '40.00', credit: '0.00', currencyCode: 'INR' },
        { accountId: cash.id, debit: '0.00', credit: '40.00', currencyCode: 'INR' },
      ],
    });
    const posted = await admin.post(`/api/v1/journals/${draft.body.id}/post`).send({ idempotencyKey: 'qa-balance-1' });
    const lines = await prisma.journalLine.findMany({ where: { journalId: posted.body.id } });
    const debit = lines.reduce((sum, line) => sum + Number(line.debit), 0);
    const credit = lines.reduce((sum, line) => sum + Number(line.credit), 0);
    expect(debit).toBe(credit);
    await expect(prisma.journal.update({ where: { id: posted.body.id }, data: { memo: 'tamper' } })).rejects.toThrow(/posted journal/);
  });
});
