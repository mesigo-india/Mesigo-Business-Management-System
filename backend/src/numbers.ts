import { Prisma } from '@prisma/client';
import { AppError } from './errors';

export async function allocateNumber(tx: Prisma.TransactionClient, documentType: string) {
  const rows = await tx.$queryRaw<Array<{ prefix: string; nextNumber: number; padding: number }>>`
    SELECT prefix, "nextNumber", padding FROM "NumberSequence" WHERE "documentType" = ${documentType} FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw new AppError(500, 'INTERNAL', 'ક્રમ મળ્યો નથી.', 'The number series is missing.');
  const nextNumber = Number(row.nextNumber);
  await tx.numberSequence.update({ where: { documentType }, data: { nextNumber: nextNumber + 1 } });
  return `${row.prefix}${String(nextNumber).padStart(Number(row.padding), '0')}`;
}
