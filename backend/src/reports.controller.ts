import { Controller, Get, Inject, Param, Req } from '@nestjs/common';
import { Require, type RequestWithUser } from './guards';
import { ReportsService } from './reports.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('reports')
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  @Get('profit-loss')
  @Require('ledger.read')
  profitLoss(@Req() req: RequestWithUser) {
    return this.reports.profitAndLoss(actor(req).companyId);
  }

  @Get('balance-sheet')
  @Require('ledger.read')
  balanceSheet(@Req() req: RequestWithUser) {
    return this.reports.balanceSheet(actor(req).companyId);
  }

  @Get('cash-flow')
  @Require('ledger.read')
  cashFlow(@Req() req: RequestWithUser) {
    return this.reports.cashFlow(actor(req).companyId);
  }

  @Get('receivables')
  @Require('ledger.read')
  receivables(@Req() req: RequestWithUser) {
    return this.reports.receivables(actor(req).companyId);
  }

  @Get('payables')
  @Require('ledger.read')
  payables(@Req() req: RequestWithUser) {
    return this.reports.payables(actor(req).companyId);
  }

  @Get('stock')
  @Require('inventory.read')
  stock(@Req() req: RequestWithUser) {
    return this.reports.stock(actor(req).companyId);
  }

  @Get('orders/:id')
  @Require('sales.read')
  order(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.reports.orderProfit(actor(req), id);
  }
}
