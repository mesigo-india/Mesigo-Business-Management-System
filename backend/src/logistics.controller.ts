import { Body, Controller, Get, Inject, Param, Post, Req } from '@nestjs/common';
import { logisticsCostSchema, logisticsJobSchema, logisticsPostSchema, trackingSchema } from '@mesigo/shared';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import { LogisticsService } from './logistics.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('logistics')
export class LogisticsController {
  constructor(@Inject(LogisticsService) private readonly logistics: LogisticsService) {}

  @Get()
  @Require('logistics.read')
  list(@Req() req: RequestWithUser) {
    return this.logistics.jobs(actor(req).companyId);
  }

  @Post()
  @Require('logistics.write')
  open(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.logistics.open(actor(req), parseBody(logisticsJobSchema, body));
  }

  @Post(':id/costs')
  @Require('logistics.write')
  cost(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.logistics.addCost(actor(req), id, parseBody(logisticsCostSchema, body));
  }

  @Post(':id/tracking')
  @Require('logistics.write')
  track(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.logistics.track(actor(req), id, parseBody(trackingSchema, body));
  }

  @Post(':id/post')
  @Require('logistics.write')
  post(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.logistics.post(actor(req), id, parseBody(logisticsPostSchema, body).idempotencyKey);
  }
}
