import { Body, Controller, Get, Inject, Param, Patch, Post, Req, Res } from '@nestjs/common';
import { checklistAddSchema, documentRuleSchema, fileUploadSchema, ruleRenameSchema } from '@mesigo/shared';
import { DocumentsService } from './documents.service';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import type { Response } from 'express';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('document-rules')
export class DocumentRuleController {
  constructor(@Inject(DocumentsService) private readonly documents: DocumentsService) {}

  @Get()
  @Require('documents.read')
  list(@Req() req: RequestWithUser) {
    return this.documents.rules(actor(req).companyId);
  }

  @Post()
  @Require('documents.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.documents.createRule(actor(req), parseBody(documentRuleSchema, body));
  }

  @Patch(':id')
  @Require('documents.write')
  rename(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.documents.renameRule(actor(req), id, parseBody(ruleRenameSchema, body).name);
  }
}

@Controller('shipments')
export class ChecklistController {
  constructor(@Inject(DocumentsService) private readonly documents: DocumentsService) {}

  @Get(':id/checklist')
  @Require('documents.read')
  checklist(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.documents.checklist(actor(req).companyId, id);
  }

  @Post(':id/checklist')
  @Require('documents.write')
  add(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.documents.addLine(actor(req), id, parseBody(checklistAddSchema, body));
  }

  @Get(':id/preview.pdf')
  @Require('documents.read')
  async preview(@Req() req: RequestWithUser, @Param('id') id: string, @Res() res: Response) {
    const buffer = await this.documents.preview(actor(req).companyId, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="mesigo-preview.pdf"');
    res.send(buffer);
  }
}

@Controller('checklist-lines')
export class ChecklistLineController {
  constructor(@Inject(DocumentsService) private readonly documents: DocumentsService) {}

  @Post(':id/not-needed')
  @Require('documents.write')
  notNeeded(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.documents.mark(actor(req), id, 'NOT_NEEDED');
  }

  @Post(':id/remove')
  @Require('documents.write')
  remove(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.documents.mark(actor(req), id, 'REMOVED');
  }

  @Post(':id/files')
  @Require('documents.write')
  file(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.documents.saveFile(actor(req), id, parseBody(fileUploadSchema, body));
  }
}
