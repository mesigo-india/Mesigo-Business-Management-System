import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('inventory', () => {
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

  it('keeps quantity at three locations and never shows a rupee column', async () => {
    const admin = request.agent(app.getHttpServer());
    expect((await admin.post('/api/v1/auth/login').send({ email: DEV_USERS.admin, password: passwords.admin })).status).toBe(201);
    const unit = await admin.post('/api/v1/units').send({ name: 'kg' });
    const supplier = await admin.post('/api/v1/parties').send({ name: 'Farm', roles: ['SUPPLIER'], supplierSource: 'FARMER' });
    const products = await admin.get('/api/v1/products');
    const onion = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const term = await prisma.paymentTerm.findFirst({ where: { audience: 'SUPPLIER', code: 'CREDIT' } });
    const order = await admin.post('/api/v1/purchase-orders').send({
      path: 'STOCK',
      supplierPartyId: supplier.body.id,
      paymentTermId: term?.id,
      productId: onion.id,
      quantity: '10',
      unitId: unit.body.id,
      price: '4.00',
      currencyCode: 'INR',
      note: 'stock buy',
    });
    const kinds = [
      ['Own shed', 'OWN'],
      ['Hired shed', 'THIRD_PARTY'],
      ['Port yard', 'PORT'],
    ] as const;
    const warehouses = [];
    for (const [name, kind] of kinds) {
      const created = await admin.post('/api/v1/warehouses').send({ name, kind });
      expect(created.status).toBe(201);
      warehouses.push(created.body);
    }
    const fromOrder = await admin.post('/api/v1/stock/receipts').send({
      warehouseId: warehouses[0].id,
      productId: onion.id,
      unitId: unit.body.id,
      quantity: '10',
      purchaseOrderId: order.body.id,
      note: 'from the order',
    });
    expect(fromOrder.status).toBe(201);
    const standalone = await admin.post('/api/v1/stock/receipts').send({
      warehouseId: warehouses[1].id,
      productId: onion.id,
      unitId: unit.body.id,
      quantity: '3',
      lotCode: 'LOT-STANDALONE',
      note: 'no purchase order',
    });
    expect(standalone.status).toBe(201);
    await admin.post('/api/v1/stock/receipts').send({
      warehouseId: warehouses[2].id,
      productId: onion.id,
      unitId: unit.body.id,
      quantity: '2',
      lotCode: 'LOT-PORT',
      note: 'at the port',
    });
    const listed = await admin.get('/api/v1/stock');
    const text = JSON.stringify(listed.body);
    expect(listed.body.valuation).toBe('POLICY_PENDING');
    expect(text).not.toMatch(/amount|price|rupee|INR/i);
    expect(listed.body.items.map((item: { warehouseKind: string }) => item.warehouseKind).sort()).toEqual(['OWN', 'PORT', 'THIRD_PARTY']);
    const tooMuch = await admin.post('/api/v1/stock/issues').send({
      lotId: fromOrder.body.lotId,
      warehouseId: warehouses[0].id,
      quantity: '11',
      note: 'too much',
    });
    expect(tooMuch.status).toBe(409);
    const issued = await admin.post('/api/v1/stock/issues').send({
      lotId: fromOrder.body.lotId,
      warehouseId: warehouses[0].id,
      quantity: '4',
      note: 'shipped',
    });
    expect(issued.status).toBe(201);
    const after = await admin.get('/api/v1/stock');
    const own = after.body.items.find((item: { warehouseKind: string }) => item.warehouseKind === 'OWN');
    expect(own.quantity).toBe('6.000');
    const reserved = await admin.post('/api/v1/stock/reservations').send({
      lotId: fromOrder.body.lotId,
      warehouseId: warehouses[0].id,
      quantity: '6',
      note: 'held',
    });
    expect(reserved.status).toBe(201);
    const over = await admin.post('/api/v1/stock/reservations').send({
      lotId: fromOrder.body.lotId,
      warehouseId: warehouses[0].id,
      quantity: '1',
      note: 'over',
    });
    expect(over.status).toBe(409);
    const moved = await admin.post('/api/v1/stock/transfers').send({
      lotId: standalone.body.lotId,
      fromWarehouseId: warehouses[1].id,
      toWarehouseId: warehouses[2].id,
      quantity: '1',
      note: 'to the port',
    });
    expect(moved.status).toBe(201);
  });
});
