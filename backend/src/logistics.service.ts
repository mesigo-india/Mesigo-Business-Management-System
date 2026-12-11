import { Inject, Injectable } from '@nestjs/common';
import type { LogisticsCostKind, PartyRoleKind } from '@prisma/client';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { moneyText } from './money';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

@Injectable()
export class LogisticsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async jobs(companyId: string) {
    const items = await this.prisma.logisticsJob.findMany({
      where: { companyId },
      include: { costs: true, tracking: true, shipment: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: items.map((job) => ({
        id: job.id,
        shipmentNumber: job.shipment.number,
        containerNumber: job.containerNumber,
        costs: job.costs.map((cost) => ({ kind: cost.kind, otherName: cost.otherName, amount: moneyText(cost.amount), currencyCode: cost.currencyCode })),
        tracking: job.tracking.map((note) => ({ note: note.note, happenedOn: note.happenedOn.toISOString().slice(0, 10) })),
        posted: false,
        journalId: null,
      })),
    };
  }

  private async party(companyId: string, id: string | null | undefined, role: PartyRoleKind) {
    if (!id) return null;
    const found = await this.prisma.party.findFirst({ where: { id, companyId, active: true, roles: { some: { role } } } });
    if (!found) throw new AppError(400, 'VALIDATION', 'આ પક્ષની ભૂમિકા મળતી નથી.', 'That party does not have the required role.');
    return found;
  }

  async open(
    actor: AuthUser,
    input: { shipmentId: string; forwarderPartyId?: string | null; chaPartyId?: string | null; shippingLinePartyId?: string | null; containerNumber?: string | null },
  ) {
    const shipment = await this.prisma.shipment.findFirst({ where: { id: input.shipmentId, companyId: actor.companyId } });
    if (!shipment) throw new AppError(404, 'NOT_FOUND', 'શિપમેન્ટ મળ્યું નથી.', 'That shipment was not found.');
    const forwarder = await this.party(actor.companyId, input.forwarderPartyId, 'FORWARDER');
    const cha = await this.party(actor.companyId, input.chaPartyId, 'CHA');
    const line = await this.party(actor.companyId, input.shippingLinePartyId, 'SHIPPING_LINE');
    const created = await this.prisma.logisticsJob.create({
      data: {
        companyId: actor.companyId,
        shipmentId: shipment.id,
        forwarderPartyId: forwarder?.id ?? null,
        chaPartyId: cha?.id ?? null,
        shippingLinePartyId: line?.id ?? null,
        containerNumber: input.containerNumber ?? null,
      },
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'logistics.open', entityType: 'logistics_job', entityId: created.id, summary: shipment.number });
    return { id: created.id, posted: false, journalId: null };
  }

  async addCost(actor: AuthUser, jobId: string, input: { kind: LogisticsCostKind; otherName?: string | null; amount: string; currencyCode: string }) {
    if (input.kind === 'OTHER' && !input.otherName) {
      throw new AppError(400, 'VALIDATION', 'અન્ય ખર્ચનું નામ લખો.', 'An other cost needs a name.');
    }
    const job = await this.prisma.logisticsJob.findFirst({ where: { id: jobId, companyId: actor.companyId } });
    if (!job) throw new AppError(404, 'NOT_FOUND', 'લોજિસ્ટિક્સ નોંધ મળી નથી.', 'That logistics job was not found.');
    const created = await this.prisma.logisticsCost.create({
      data: { jobId: job.id, kind: input.kind, otherName: input.kind === 'OTHER' ? input.otherName : null, amount: input.amount, currencyCode: input.currencyCode },
    });
    return { id: created.id, journalId: null, posted: false };
  }

  async track(actor: AuthUser, jobId: string, input: { note: string; happenedOn: string }) {
    const job = await this.prisma.logisticsJob.findFirst({ where: { id: jobId, companyId: actor.companyId } });
    if (!job) throw new AppError(404, 'NOT_FOUND', 'લોજિસ્ટિક્સ નોંધ મળી નથી.', 'That logistics job was not found.');
    const created = await this.prisma.trackingNote.create({ data: { jobId: job.id, note: input.note, happenedOn: new Date(input.happenedOn) } });
    return { id: created.id, checklistLineId: null };
  }

  async post(actor: AuthUser, jobId: string, idempotencyKey: string) {
    const job = await this.prisma.logisticsJob.findFirst({ where: { id: jobId, companyId: actor.companyId } });
    if (!job) throw new AppError(404, 'NOT_FOUND', 'લોજિસ્ટિક્સ નોંધ મળી નથી.', 'That logistics job was not found.');
    const existing = await this.prisma.logisticsPost.findUnique({ where: { idempotencyKey } });
    if (!existing) {
      await this.prisma.logisticsPost.create({ data: { jobId: job.id, idempotencyKey, status: 'DISABLED', journalId: null } });
    }
    throw new AppError(409, 'POLICY_PENDING', 'લોજિસ્ટિક્સ ખર્ચની પોસ્ટ મંજૂર નથી.', 'Logistics cost posting is not approved.');
  }
}
