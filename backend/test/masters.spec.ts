import type { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { INCOTERMS_2020 } from '@mesigo/shared';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('masters', () => {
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
    const response = await agent.post('/api/v1/auth/login').send({ email, password: email === DEV_USERS.trade ? passwords.trade : passwords.admin });
    expect(response.status).toBe(201);
    return agent;
  }

  it('keeps one party in two roles and does not invent a tax category from the source', async () => {
    const admin = await login(DEV_USERS.admin);
    const created = await admin.post('/api/v1/parties').send({
      name: 'Shanti Exports',
      roles: ['BUYER', 'SUPPLIER'],
      supplierSource: 'FARMER',
      buyerKind: 'IMPORTER',
    });
    expect(created.status).toBe(201);
    expect(created.body.roles.sort()).toEqual(['BUYER', 'SUPPLIER']);
    expect(created.body.supplierSource).toBe('FARMER');
    expect(created.body.taxCategory).toBeNull();
    expect(JSON.stringify(created.body)).not.toMatch(/taxRate|GSTIN|HSN/i);
    const trade = await login(DEV_USERS.trade);
    expect((await trade.post('/api/v1/parties').send({ name: 'Blocked', roles: ['BUYER'] })).status).toBe(403);
    expect((await admin.delete(`/api/v1/parties/${created.body.id}`)).status).toBe(404);
    const off = await admin.patch(`/api/v1/parties/${created.body.id}`).send({ active: false });
    expect(off.status).toBe(200);
    expect(off.body.active).toBe(false);
  });

  it('keeps Fresh Onion and Dehydrated Onion apart, adds a grade, and leaves HSN empty', async () => {
    const admin = await login(DEV_USERS.admin);
    const products = await admin.get('/api/v1/products');
    const names = products.body.items.map((item: { nameEn: string }) => item.nameEn);
    expect(names).toEqual(expect.arrayContaining(['Fresh Onion', 'Dehydrated Onion', 'Cumin Seeds', 'Potatoes']));
    const fresh = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Fresh Onion');
    const dry = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Dehydrated Onion');
    expect(fresh.id).not.toBe(dry.id);
    expect(products.body.items.every((item: { hsn: null }) => item.hsn === null)).toBe(true);
    expect((await admin.post('/api/v1/products').send({ nameEn: 'Extra', nameGu: 'વધારે', hsn: '0703' })).status).toBe(400);
    const cumin = products.body.items.find((item: { nameEn: string }) => item.nameEn === 'Cumin Seeds');
    const grade = await admin.post('/api/v1/grades').send({ productId: cumin.id, name: 'Machine clean' });
    expect(grade.status).toBe(201);
    const grades = await admin.get('/api/v1/grades');
    expect(grades.body.items.map((item: { name: string }) => item.name)).toEqual(expect.arrayContaining(['BR Ajmeri', 'Selam', 'Machine clean']));
  });

  it('accepts three warehouse kinds, an empty rule list, and no default Incoterm', async () => {
    const admin = await login(DEV_USERS.admin);
    for (const kind of ['OWN', 'THIRD_PARTY', 'PORT'] as const) {
      const row = await admin.post('/api/v1/warehouses').send({ name: kind, kind });
      expect(row.status).toBe(201);
    }
    const rules = await admin.get('/api/v1/destination-rules');
    expect(rules.body.items).toEqual([]);
    const products = await admin.get('/api/v1/products');
    const countries = await admin.get('/api/v1/countries');
    const rule = await admin.post('/api/v1/destination-rules').send({
      productId: products.body.items[0].id,
      countryId: countries.body.items[0].id,
    });
    expect(rule.status).toBe(201);
    expect(rule.body.documents).toEqual([]);
    const incoterms = await admin.get('/api/v1/incoterms');
    expect(incoterms.body.defaultCode).toBeNull();
    expect(incoterms.body.items.map((item: { code: string }) => item.code).sort()).toEqual([...INCOTERMS_2020].sort());
    const terms = await admin.get('/api/v1/payment-terms');
    expect(terms.body.percentages).toBe('PENDING');
    expect(terms.body.items.filter((item: { audience: string }) => item.audience === 'BUYER').map((item: { code: string }) => item.code)).toContain('LC');
    expect(terms.body.items.filter((item: { audience: string }) => item.audience === 'SUPPLIER').map((item: { nameEn: string }) => item.nameEn)).toContain('After Delivery');
    const found = await admin.get('/api/v1/search').query({ q: 'onion' });
    expect(found.body.products.map((item: { nameEn: string }) => item.nameEn).sort()).toEqual(['Dehydrated Onion', 'Fresh Onion']);
  });

  it('refuses a stored HSN code in the database', async () => {
    const product = await prisma.product.findFirst({ where: { nameEn: 'Fresh Onion' } });
    await expect(
      prisma.product.update({ where: { id: product?.id }, data: { hsn: '070310' } }),
    ).rejects.toBeInstanceOf(Prisma.PrismaClientUnknownRequestError);
  });
});
