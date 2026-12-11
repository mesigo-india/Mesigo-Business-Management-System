import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { requireProduct } from './ownership';
import { renderChecklistPreview } from './pdf';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

const storageRoot = join(process.cwd(), 'storage', 'documents');

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async freeze(tx: Prisma.TransactionClient, companyId: string, shipmentId: string, salesOrderId: string) {
    const order = await tx.salesOrder.findUnique({
      where: { id: salesOrderId },
      include: { proforma: { include: { quotation: { include: { inquiry: { include: { lines: true } } } } } } },
    });
    if (!order) return;
    const productIds = order.proforma.quotation.inquiry.lines.map((line) => line.productId);
    const countryId = order.proforma.quotation.inquiry.destinationCountryId;
    const rules = await tx.documentRule.findMany({ where: { companyId, active: true } });
    const matched = rules.filter((rule) => {
      const productOk = !rule.productId || productIds.includes(rule.productId);
      const countryOk = !rule.countryId || rule.countryId === countryId;
      return productOk && countryOk;
    });
    if (!matched.length) return;
    await tx.checklistLine.createMany({
      data: matched.map((rule) => ({ shipmentId, name: rule.name, required: rule.required, state: 'REQUIRED' as const })),
    });
  }

  async rules(companyId: string) {
    const items = await this.prisma.documentRule.findMany({ where: { companyId, active: true }, orderBy: { name: 'asc' } });
    return { items: items.map((row) => ({ id: row.id, name: row.name, productId: row.productId, countryId: row.countryId, required: row.required })) };
  }

  async createRule(actor: AuthUser, input: { name: string; productId?: string | null; countryId?: string | null; required: boolean }) {
    if (input.productId) await requireProduct(this.prisma, actor.companyId, input.productId);
    const created = await this.prisma.documentRule.create({
      data: {
        companyId: actor.companyId,
        name: input.name,
        productId: input.productId ?? null,
        countryId: input.countryId ?? null,
        required: input.required,
      },
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'document.rule', entityType: 'document_rule', entityId: created.id, summary: created.name });
    return { id: created.id, name: created.name };
  }

  async renameRule(actor: AuthUser, id: string, name: string) {
    const current = await this.prisma.documentRule.findFirst({ where: { id, companyId: actor.companyId } });
    if (!current) throw new AppError(404, 'NOT_FOUND', 'નિયમ મળ્યો નથી.', 'That rule was not found.');
    await this.prisma.documentRule.update({ where: { id: current.id }, data: { name } });
    return { id: current.id, name };
  }

  async checklist(companyId: string, shipmentId: string) {
    const shipment = await this.prisma.shipment.findFirst({ where: { id: shipmentId, companyId } });
    if (!shipment) throw new AppError(404, 'NOT_FOUND', 'શિપમેન્ટ મળ્યું નથી.', 'That shipment was not found.');
    const items = await this.prisma.checklistLine.findMany({ where: { shipmentId: shipment.id }, include: { files: true }, orderBy: { createdAt: 'asc' } });
    return {
      shipmentId: shipment.id,
      items: items.map((row) => ({
        id: row.id,
        name: row.name,
        required: row.required,
        state: row.state,
        reference: row.reference,
        files: row.files.map((file) => ({ id: file.id, originalName: file.originalName })),
      })),
    };
  }

  async addLine(actor: AuthUser, shipmentId: string, input: { name: string; required: boolean }) {
    const shipment = await this.prisma.shipment.findFirst({ where: { id: shipmentId, companyId: actor.companyId } });
    if (!shipment) throw new AppError(404, 'NOT_FOUND', 'શિપમેન્ટ મળ્યું નથી.', 'That shipment was not found.');
    const created = await this.prisma.checklistLine.create({
      data: { shipmentId: shipment.id, name: input.name, required: input.required, state: 'REQUIRED' },
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'checklist.add', entityType: 'checklist_line', entityId: created.id, summary: created.name });
    return { id: created.id, name: created.name, state: created.state };
  }

  async mark(actor: AuthUser, id: string, state: 'NOT_NEEDED' | 'REMOVED') {
    const line = await this.prisma.checklistLine.findFirst({ where: { id, shipment: { companyId: actor.companyId } } });
    if (!line) throw new AppError(404, 'NOT_FOUND', 'ચેકલિસ્ટ લાઇન મળી નથી.', 'That checklist line was not found.');
    await this.prisma.checklistLine.update({ where: { id: line.id }, data: { state } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: state === 'REMOVED' ? 'checklist.remove' : 'checklist.not_needed',
      entityType: 'checklist_line',
      entityId: line.id,
      summary: line.name,
    });
    return { id: line.id, state };
  }

  async saveFile(actor: AuthUser, id: string, input: { filename: string; contentBase64: string }) {
    const line = await this.prisma.checklistLine.findFirst({ where: { id, shipment: { companyId: actor.companyId } } });
    if (!line) throw new AppError(404, 'NOT_FOUND', 'ચેકલિસ્ટ લાઇન મળી નથી.', 'That checklist line was not found.');
    const originalName = input.filename.replace(/[/\\]/g, '').replace(/\.\./g, '');
    if (!originalName || originalName !== input.filename) {
      throw new AppError(400, 'VALIDATION', 'ફાઇલનું નામ સીધું હોવું જોઈએ.', 'The file name must not include a path.');
    }
    const bytes = Buffer.from(input.contentBase64, 'base64');
    if (!bytes.length || bytes.length > 1_000_000) {
      throw new AppError(400, 'VALIDATION', 'ફાઇલ ખાલી છે અથવા મર્યાદા કરતાં મોટી છે.', 'The file is empty or larger than the limit.');
    }
    const storedName = `${line.id}-${Date.now()}.bin`;
    await mkdir(join(storageRoot, line.id), { recursive: true });
    await writeFile(join(storageRoot, line.id, storedName), bytes);
    const created = await this.prisma.documentFile.create({ data: { checklistLineId: line.id, storedName, originalName } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'checklist.file', entityType: 'document_file', entityId: created.id, summary: originalName });
    return { id: created.id, originalName };
  }

  async preview(companyId: string, shipmentId: string) {
    const shipment = await this.prisma.shipment.findFirst({ where: { id: shipmentId, companyId }, include: { company: true, checklist: true } });
    if (!shipment) throw new AppError(404, 'NOT_FOUND', 'શિપમેન્ટ મળ્યું નથી.', 'That shipment was not found.');
    const lines = shipment.checklist.filter((line) => line.state !== 'REMOVED').map((line) => line.name);
    return renderChecklistPreview({ legalName: shipment.company.legalName, shipmentNumber: shipment.number, lines });
  }
}
