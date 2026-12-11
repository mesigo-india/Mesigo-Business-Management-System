import type { PrismaClient } from '@prisma/client';
import { AppError } from './errors';

type Db = PrismaClient;

export async function requireProduct(db: Db, companyId: string, id: string) {
  const row = await db.product.findFirst({ where: { id, companyId } });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'માલ મળ્યો નથી.', 'That product was not found.');
  return row;
}

export async function requireUnit(db: Db, companyId: string, id: string) {
  const row = await db.unit.findFirst({ where: { id, companyId } });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'એકમ મળ્યો નથી.', 'That unit was not found.');
  return row;
}

export async function requireGrade(db: Db, companyId: string, id: string) {
  const row = await db.grade.findFirst({ where: { id, product: { companyId } } });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'ગ્રેડ મળ્યો નથી.', 'That grade was not found.');
  return row;
}

export async function requireWarehouse(db: Db, companyId: string, id: string) {
  const row = await db.warehouse.findFirst({ where: { id, companyId, active: true } });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'વેરહાઉસ મળ્યું નથી.', 'That warehouse was not found.');
  return row;
}

export async function requireGoods(
  db: Db,
  companyId: string,
  input: { productId: string; unitId: string; gradeId?: string | null },
) {
  await requireProduct(db, companyId, input.productId);
  await requireUnit(db, companyId, input.unitId);
  if (input.gradeId) await requireGrade(db, companyId, input.gradeId);
}
