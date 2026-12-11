import { Prisma } from '@prisma/client';
import { AppError } from './errors';

const MAX_MONEY = new Prisma.Decimal('999999999999.99');

export function parseMoney(value: string): Prisma.Decimal {
  const amount = new Prisma.Decimal(value);
  if (amount.isNegative() || amount.gt(MAX_MONEY)) {
    throw new AppError(400, 'VALIDATION', 'રકમ સ્વીકાર્ય નથી.', 'This amount is not accepted.');
  }
  return amount;
}

export function assertOneSide(debit: Prisma.Decimal, credit: Prisma.Decimal) {
  const debitOn = debit.gt(0);
  const creditOn = credit.gt(0);
  if (debitOn === creditOn) {
    throw new AppError(
      400,
      'VALIDATION',
      'એક લાઇન પર ડેબિટ અથવા ક્રેડિટ હોવી જોઈએ, બંને નહીં.',
      'A line needs a debit or a credit, not both and not neither.',
    );
  }
}

export function moneyText(value: Prisma.Decimal): string {
  return value.toFixed(2);
}
