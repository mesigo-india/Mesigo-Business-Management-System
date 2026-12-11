import { Body, Controller, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { inspectionSchema, shipmentCreateSchema, shipmentPatchSchema } from '@mesigo/shared';
import { ExportService } from './export.service';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import { QualityService } from './quality.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('shipments')
export class ShipmentController {
  constructor(
    @Inject(QualityService) private readonly quality: QualityService,
    @Inject(ExportService) private readonly exports: ExportService,
  ) {}

  @Get()
  @Require('quality.read')
  list(@Req() req: RequestWithUser) {
    return this.quality.shipments(actor(req).companyId);
  }

  @Post()
  @Require('quality.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.quality.createShipment(actor(req), parseBody(shipmentCreateSchema, body).salesOrderId);
  }

  @Patch(':id')
  @Require('export.write')
  update(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.exports.update(actor(req), id, parseBody(shipmentPatchSchema, body));
  }

  @Post(':id/post')
  @Require('export.write')
  post(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.exports.post(actor(req), id);
  }
}

@Controller('inspections')
export class InspectionController {
  constructor(@Inject(QualityService) private readonly quality: QualityService) {}

  @Get()
  @Require('quality.read')
  list(@Req() req: RequestWithUser) {
    return this.quality.inspections(actor(req).companyId);
  }

  @Post()
  @Require('quality.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.quality.inspect(actor(req), parseBody(inspectionSchema, body));
  }
}
