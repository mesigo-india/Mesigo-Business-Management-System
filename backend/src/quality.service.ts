import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from './audit.service';
import { DocumentsService } from './documents.service';
import { AppError } from './errors';
import { allocateNumber } from './numbers';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

@Injectable()
export class QualityService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(DocumentsService) private readonly documents: DocumentsService,
  ) {}

  async shipments(companyId: string) {
    const items = await this.prisma.shipment.findMany({ where: { companyId }, include: { exporter: true, company: true }, orderBy: { createdAt: 'desc' } });
    return {
      items: items.map((row) => ({
        id: row.id,
        number: row.number,
        salesOrderId: row.salesOrderId,
        incotermCode: row.incotermCode,
        exporter: row.exporter ? { kind: 'PARTY' as const, partyId: row.exporter.id, name: row.exporter.name } : { kind: 'MESIGO' as const, name: row.company.legalName },
        gstChoice: row.gstChoice,
        gstRate: null,
        gstAmount: null,
        inferredFromBuyer: false,
      })),
    };
  }

  async createShipment(actor: AuthUser, salesOrderId: string) {
    const order = await this.prisma.salesOrder.findFirst({ where: { id: salesOrderId, companyId: actor.companyId } });
    if (!order) throw new AppError(404, 'NOT_FOUND', 'Sales order મળ્યો નથી.', 'That sales order was not found.');
    const created = await this.prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, 'shipment');
      const created = await tx.shipment.create({ data: { companyId: actor.companyId, number, salesOrderId: order.id, incotermCode: order.incotermCode, exporterPartyId: null, gstChoice: null } });
      await this.documents.freeze(tx, actor.companyId, created.id, order.id);
      return created;
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'shipment.create', entityType: 'shipment', entityId: created.id, summary: created.number });
    return {
      id: created.id,
      number: created.number,
      salesOrderId: created.salesOrderId,
      incotermCode: created.incotermCode,
      exporter: { kind: 'MESIGO' as const },
      gstChoice: null,
      gstRate: null,
      gstAmount: null,
      inferredFromBuyer: false,
    };
  }

  async inspections(companyId: string) {
    const items = await this.prisma.inspection.findMany({ where: { companyId }, orderBy: { createdAt: 'asc' } });
    return {
      items: items.map((row) => ({
        id: row.id,
        stage: row.stage,
        result: row.result,
        note: row.note,
        lotId: row.lotId,
        shipmentId: row.shipmentId,
        coaRequired: false,
      })),
    };
  }

  async inspect(
    actor: AuthUser,
    input: { stage: 'INWARD' | 'PRE_EXPORT'; result: 'PASS' | 'FAIL'; note: string; lotId?: string | null; shipmentId?: string | null },
  ) {
    if (input.stage === 'INWARD') {
      if (!input.lotId || input.shipmentId) {
        throw new AppError(400, 'VALIDATION', 'આવક તપાસ લોટ સાથે છે.', 'An inward inspection belongs to a lot.');
      }
      const lot = await this.prisma.lot.findFirst({ where: { id: input.lotId, companyId: actor.companyId } });
      if (!lot) throw new AppError(404, 'NOT_FOUND', 'લોટ મળ્યો નથી.', 'That lot was not found.');
    } else {
      if (!input.shipmentId || input.lotId) {
        throw new AppError(400, 'VALIDATION', 'નિકાસ પહેલાંની તપાસ શિપમેન્ટ સાથે છે.', 'A pre-export inspection belongs to a shipment.');
      }
      const shipment = await this.prisma.shipment.findFirst({ where: { id: input.shipmentId, companyId: actor.companyId } });
      if (!shipment) throw new AppError(404, 'NOT_FOUND', 'શિપમેન્ટ મળ્યું નથી.', 'That shipment was not found.');
    }
    const created = await this.prisma.inspection.create({
      data: {
        companyId: actor.companyId,
        stage: input.stage,
        result: input.result,
        note: input.note,
        lotId: input.lotId ?? null,
        shipmentId: input.shipmentId ?? null,
      },
    });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'inspection.create',
      entityType: 'inspection',
      entityId: created.id,
      summary: `${created.stage} ${created.result}`,
    });
    return { id: created.id, stage: created.stage, result: created.result, lotId: created.lotId, shipmentId: created.shipmentId, coaRequired: false };
  }
}
