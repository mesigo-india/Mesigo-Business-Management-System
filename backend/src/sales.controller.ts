import { Body, Controller, Get, Inject, Param, Post, Req } from '@nestjs/common';
import {
  comparisonSchema,
  conversationSchema,
  followUpSchema,
  inquiryCreateSchema,
  proformaCreateSchema,
  quotationCreateSchema,
  salesOrderCreateSchema,
} from '@mesigo/shared';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import { SalesService } from './sales.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('buyers')
export class BuyerController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Get()
  @Require('sales.read')
  list(@Req() req: RequestWithUser) {
    return this.sales.buyers(actor(req).companyId);
  }
}

@Controller('inquiries')
export class InquiryController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Get()
  @Require('sales.read')
  list(@Req() req: RequestWithUser) {
    return this.sales.inquiries(actor(req).companyId);
  }

  @Post()
  @Require('sales.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.sales.createInquiry(actor(req), parseBody(inquiryCreateSchema, body));
  }

  @Get(':id/rules')
  @Require('sales.read')
  rules(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.sales.inquiryRules(actor(req).companyId, id);
  }

  @Get(':id')
  @Require('sales.read')
  one(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.sales.inquiry(actor(req).companyId, id);
  }
}

@Controller('comparisons')
export class ComparisonController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Post()
  @Require('sales.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.sales.addComparison(actor(req), parseBody(comparisonSchema, body));
  }
}

@Controller('quotations')
export class QuotationController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Post()
  @Require('sales.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.sales.createQuotation(actor(req), parseBody(quotationCreateSchema, body));
  }

  @Get(':id')
  @Require('sales.read')
  one(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.sales.quotation(actor(req), id);
  }
}

@Controller('proformas')
export class ProformaController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Post()
  @Require('sales.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.sales.createProforma(actor(req), parseBody(proformaCreateSchema, body).quotationId);
  }
}

@Controller('sales-orders')
export class SalesOrderController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Get()
  @Require('sales.read')
  list(@Req() req: RequestWithUser) {
    return this.sales.orders(actor(req).companyId);
  }

  @Post()
  @Require('sales.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.sales.createOrder(actor(req), parseBody(salesOrderCreateSchema, body));
  }
}

@Controller('conversations')
export class ConversationController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Get(':partyId')
  @Require('sales.read')
  list(@Req() req: RequestWithUser, @Param('partyId') partyId: string) {
    return this.sales.conversations(actor(req).companyId, partyId);
  }

  @Post()
  @Require('sales.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.sales.addConversation(actor(req), parseBody(conversationSchema, body));
  }
}

@Controller('follow-ups')
export class FollowUpController {
  constructor(@Inject(SalesService) private readonly sales: SalesService) {}

  @Get()
  @Require('sales.read')
  list(@Req() req: RequestWithUser) {
    return this.sales.followUps(actor(req).companyId);
  }

  @Post()
  @Require('sales.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.sales.addFollowUp(actor(req), parseBody(followUpSchema, body));
  }
}
