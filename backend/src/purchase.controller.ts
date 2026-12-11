import { Body, Controller, Get, Inject, Post, Query, Req } from '@nestjs/common';
import { purchaseBillSchema, purchaseExpenseSchema, purchaseNeedSchema, purchaseOrderSchema, supplierQuoteSchema } from '@mesigo/shared';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import { PurchaseService } from './purchase.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('purchase-needs')
export class PurchaseNeedController {
  constructor(@Inject(PurchaseService) private readonly purchase: PurchaseService) {}

  @Get()
  @Require('purchase.read')
  list(@Req() req: RequestWithUser) {
    return this.purchase.needs(actor(req).companyId);
  }

  @Post()
  @Require('purchase.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.purchase.createNeed(actor(req), parseBody(purchaseNeedSchema, body));
  }
}

@Controller('supplier-quotes')
export class SupplierQuoteController {
  constructor(@Inject(PurchaseService) private readonly purchase: PurchaseService) {}

  @Get('compare')
  @Require('purchase.read')
  compare(@Req() req: RequestWithUser, @Query('productId') productId: string, @Query('unitId') unitId: string, @Query('gradeId') gradeId?: string) {
    return this.purchase.compare(actor(req).companyId, productId, unitId, gradeId);
  }

  @Get()
  @Require('purchase.read')
  list(@Req() req: RequestWithUser) {
    return this.purchase.quotes(actor(req).companyId);
  }

  @Post()
  @Require('purchase.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.purchase.createQuote(actor(req), parseBody(supplierQuoteSchema, body));
  }
}

@Controller('purchase-orders')
export class PurchaseOrderController {
  constructor(@Inject(PurchaseService) private readonly purchase: PurchaseService) {}

  @Get()
  @Require('purchase.read')
  list(@Req() req: RequestWithUser) {
    return this.purchase.orders(actor(req).companyId);
  }

  @Post()
  @Require('purchase.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.purchase.createOrder(actor(req), parseBody(purchaseOrderSchema, body));
  }
}

@Controller('purchase-bills')
export class PurchaseBillController {
  constructor(@Inject(PurchaseService) private readonly purchase: PurchaseService) {}

  @Post()
  @Require('purchase.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.purchase.createBill(actor(req), parseBody(purchaseBillSchema, body));
  }
}

@Controller('purchase-expenses')
export class PurchaseExpenseController {
  constructor(@Inject(PurchaseService) private readonly purchase: PurchaseService) {}

  @Post()
  @Require('purchase.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.purchase.createExpense(actor(req), parseBody(purchaseExpenseSchema, body));
  }
}
