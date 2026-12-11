import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError } from './errors';
import { InventoryService } from './inventory.service';
import { moneyText } from './money';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

type PostedLine = {
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
  account: { group: string; reportTag: string | null };
};

@Injectable()
export class ReportsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(InventoryService) private readonly inventory: InventoryService,
  ) {}

  private async posted(companyId: string) {
    return this.prisma.journalLine.findMany({
      where: { journal: { status: 'POSTED', period: { companyId } } },
      include: { account: true },
    });
  }

  private net(lines: PostedLine[], match: (line: PostedLine) => boolean, direction: 'debit' | 'credit') {
    const total = lines.reduce((sum, line) => {
      if (!match(line)) return sum;
      const movement = line.debit.minus(line.credit);
      return sum.plus(direction === 'debit' ? movement : movement.neg());
    }, new Prisma.Decimal(0));
    return moneyText(total);
  }

  async profitAndLoss(companyId: string) {
    const lines = await this.posted(companyId);
    return {
      source: 'posted-journals' as const,
      profit: 'POLICY_PENDING' as const,
      income: this.net(lines, (line) => line.account.group === 'INCOME', 'credit'),
      expense: this.net(lines, (line) => line.account.group === 'EXPENSE', 'debit'),
    };
  }

  async balanceSheet(companyId: string) {
    const lines = await this.posted(companyId);
    return {
      source: 'posted-journals' as const,
      profit: 'POLICY_PENDING' as const,
      asset: this.net(lines, (line) => line.account.group === 'ASSET', 'debit'),
      liability: this.net(lines, (line) => line.account.group === 'LIABILITY', 'credit'),
      equity: this.net(lines, (line) => line.account.group === 'EQUITY', 'credit'),
    };
  }

  async cashFlow(companyId: string) {
    const lines = await this.posted(companyId);
    return {
      source: 'posted-journals' as const,
      profit: 'POLICY_PENDING' as const,
      cash: this.net(lines, (line) => line.account.reportTag === 'cash', 'debit'),
      bank: this.net(lines, (line) => line.account.reportTag === 'bank', 'debit'),
    };
  }

  async receivables(companyId: string) {
    const lines = await this.posted(companyId);
    return { source: 'posted-journals' as const, amount: this.net(lines, (line) => line.account.reportTag === 'receivable', 'debit') };
  }

  async payables(companyId: string) {
    const lines = await this.posted(companyId);
    return { source: 'posted-journals' as const, amount: this.net(lines, (line) => line.account.reportTag === 'payable', 'credit') };
  }

  async stock(companyId: string) {
    const stock = await this.inventory.stock(companyId);
    return { valuation: 'POLICY_PENDING' as const, items: stock.items };
  }

  async orderProfit(actor: AuthUser, id: string) {
    const order = await this.prisma.salesOrder.findFirst({
      where: { id, companyId: actor.companyId },
      include: { proforma: { include: { quotation: true } } },
    });
    if (!order) throw new AppError(404, 'NOT_FOUND', 'Sales order મળ્યો નથી.', 'That sales order was not found.');
    const margin = order.proforma.quotation.marginAmount;
    return {
      salesOrderId: order.id,
      profit: 'POLICY_PENDING' as const,
      marginAmount: actor.permissions.includes('margin.read') && margin ? moneyText(margin) : null,
    };
  }
}
