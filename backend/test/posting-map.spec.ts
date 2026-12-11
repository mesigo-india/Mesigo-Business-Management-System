import type { INestApplication } from '@nestjs/common';
import { POSTING_INTENT_KINDS } from '@mesigo/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLoginFailures } from '../src/auth.service';
import { createApp } from '../src/create-app';
import { PrismaService, resetDatabase } from '../src/prisma.service';
import { DEV_USERS, devPasswords, seed } from '../src/seed-data';

const passwords = devPasswords();

describe('posting map', () => {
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

  it('keeps every commercial posting disabled and idempotent', async () => {
    const admin = request.agent(app.getHttpServer());
    expect((await admin.post('/api/v1/auth/login').send({ email: DEV_USERS.admin, password: passwords.admin })).status).toBe(201);
    const linesBefore = await prisma.journalLine.count();
    const journalsBefore = await prisma.journal.count();
    for (const kind of POSTING_INTENT_KINDS) {
      const response = await admin.post('/api/v1/posting-intents').send({
        kind,
        sourceType: kind.toLowerCase(),
        sourceId: `src-${kind}`,
        idempotencyKey: `intent-${kind}`,
      });
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('POLICY_PENDING');
    }
    const again = await admin.post('/api/v1/posting-intents').send({
      kind: 'SALE_INVOICE',
      sourceType: 'sale_invoice',
      sourceId: 'src-SALE_INVOICE',
      idempotencyKey: 'intent-SALE_INVOICE',
    });
    expect(again.status).toBe(409);
    expect(await prisma.postingIntent.count()).toBe(POSTING_INTENT_KINDS.length);
    const rows = await prisma.postingIntent.findMany();
    expect(rows.every((row) => row.status === 'DISABLED' && row.journalId === null)).toBe(true);
    expect(await prisma.journalLine.count()).toBe(linesBefore);
    expect(await prisma.journal.count()).toBe(journalsBefore);
    const listed = await admin.get('/api/v1/posting-intents');
    expect(listed.body.items).toHaveLength(POSTING_INTENT_KINDS.length);
    expect(listed.body.items.every((item: { journalId: null; status: string }) => item.journalId === null && item.status === 'DISABLED')).toBe(true);
  });
});
