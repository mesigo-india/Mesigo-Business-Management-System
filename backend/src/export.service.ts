import { Inject, Injectable } from '@nestjs/common';
import type { GstChoice } from '@prisma/client';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

@Injectable()
export class ExportService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async update(actor: AuthUser, id: string, input: { exporterPartyId: string | null; gstChoice: GstChoice }) {
    const shipment = await this.prisma.shipment.findFirst({ where: { id, companyId: actor.companyId }, include: { company: true, exporter: true } });
    if (!shipment) throw new AppError(404, 'NOT_FOUND', 'શિપમેન્ટ મળ્યું નથી.', 'That shipment was not found.');
    if (input.exporterPartyId) {
      const party = await this.prisma.party.findFirst({ where: { id: input.exporterPartyId, companyId: actor.companyId, active: true } });
      if (!party) throw new AppError(404, 'NOT_FOUND', 'નિકાસકાર પક્ષ મળ્યો નથી.', 'That exporter party was not found.');
    }
    const updated = await this.prisma.shipment.update({
      where: { id: shipment.id },
      data: { exporterPartyId: input.exporterPartyId, gstChoice: input.gstChoice },
      include: { company: true, exporter: true },
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'shipment.export', entityType: 'shipment', entityId: updated.id, summary: updated.gstChoice ?? 'choice' });
    return {
      id: updated.id,
      incotermCode: updated.incotermCode,
      exporter: updated.exporter ? { kind: 'PARTY' as const, partyId: updated.exporter.id, name: updated.exporter.name } : { kind: 'MESIGO' as const, name: updated.company.legalName },
      gstChoice: updated.gstChoice,
      gstRate: null,
      gstAmount: null,
      inferredFromBuyer: false,
    };
  }

  async post(actor: AuthUser, id: string) {
    const shipment = await this.prisma.shipment.findFirst({ where: { id, companyId: actor.companyId } });
    if (!shipment) throw new AppError(404, 'NOT_FOUND', 'શિપમેન્ટ મળ્યું નથી.', 'That shipment was not found.');
    if (shipment.exporterPartyId) {
      throw new AppError(
        409,
        'POLICY_PENDING',
        'ખાસ નિકાસકારનું હિસાબી સ્વરૂપ મંજૂર નથી. પોસ્ટ અટકે છે.',
        'The ledger form of a special exporter is not approved. Posting stays blocked.',
      );
    }
    throw new AppError(409, 'POLICY_PENDING', 'વેચાણ ઇન્વોઇસની પોસ્ટ મંજૂર નથી.', 'Sales invoice posting is not approved.');
  }
}
