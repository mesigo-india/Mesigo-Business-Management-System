import { Body, Controller, Get, Inject, Param, Post, Req } from '@nestjs/common';
import { receiptSchema, reservationSchema, stockMoveSchema, transferSchema } from '@mesigo/shared';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import { InventoryService } from './inventory.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('stock')
export class StockController {
  constructor(@Inject(InventoryService) private readonly inventory: InventoryService) {}

  @Get()
  @Require('inventory.read')
  list(@Req() req: RequestWithUser) {
    return this.inventory.stock(actor(req).companyId);
  }

  @Post('receipts')
  @Require('inventory.write')
  receive(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.inventory.receive(actor(req), parseBody(receiptSchema, body));
  }

  @Post('issues')
  @Require('inventory.write')
  issue(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.inventory.issue(actor(req), parseBody(stockMoveSchema, body));
  }

  @Post('transfers')
  @Require('inventory.write')
  transfer(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.inventory.transfer(actor(req), parseBody(transferSchema, body));
  }

  @Post('reservations')
  @Require('inventory.write')
  reserve(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.inventory.reserve(actor(req), parseBody(reservationSchema, body));
  }

  @Post('reservations/:id/release')
  @Require('inventory.write')
  release(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.inventory.release(actor(req), id);
  }
}
