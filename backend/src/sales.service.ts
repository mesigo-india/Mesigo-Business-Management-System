import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type SupplyPath } from '@prisma/client';
import { INCOTERMS_2020 } from '@mesigo/shared';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { moneyText, parseMoney } from './money';
import { allocateNumber } from './numbers';
import { requireGoods } from './ownership';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

type LineInput = { productId: string; gradeId?: string | null; quantity: string; unitId: string; price?: string };

@Injectable()
export class SalesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private margin(actor: AuthUser, amount: Prisma.Decimal | null) {
    return {
      marginAmount: actor.permissions.includes('margin.read') && amount ? moneyText(amount) : null,
      marginVisible: actor.permissions.includes('margin.read'),
      profit: 'POLICY_PENDING' as const,
      rateApplied: null,
    };
  }

  async buyers(companyId: string) {
    const items = await this.prisma.party.findMany({
      where: { companyId, active: true, roles: { some: { role: 'BUYER' } } },
      orderBy: { name: 'asc' },
    });
    return { items: items.map((party) => ({ id: party.id, name: party.name })) };
  }

  async inquiries(companyId: string) {
    const items = await this.prisma.inquiry.findMany({
      where: { companyId },
      include: { buyer: true, destination: true, lines: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: items.map((row) => ({
        id: row.id,
        number: row.number,
        buyerName: row.buyer.name,
        destination: row.destination?.nameEn ?? null,
        lineCount: row.lines.length,
      })),
    };
  }

  async inquiry(companyId: string, id: string) {
    const row = await this.prisma.inquiry.findFirst({
      where: { id, companyId },
      include: { lines: { include: { comparisons: true, product: true } }, buyer: true, destination: true },
    });
    if (!row) throw new AppError(404, 'NOT_FOUND', 'પૂછપરછ મળી નથી.', 'That inquiry was not found.');
    return row;
  }

  async createInquiry(
    actor: AuthUser,
    input: { buyerPartyId: string; destinationCountryId?: string | null; note: string; lines: LineInput[] },
  ) {
    const buyer = await this.prisma.party.findFirst({
      where: { id: input.buyerPartyId, companyId: actor.companyId, roles: { some: { role: 'BUYER' } } },
    });
    if (!buyer) throw new AppError(404, 'NOT_FOUND', 'ખરીદદાર મળ્યો નથી.', 'That buyer was not found.');
    for (const line of input.lines) await requireGoods(this.prisma, actor.companyId, line);
    const created = await this.prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, 'inquiry');
      return tx.inquiry.create({
        data: {
          companyId: actor.companyId,
          number,
          buyerPartyId: buyer.id,
          destinationCountryId: input.destinationCountryId ?? null,
          note: input.note,
          lines: {
            create: input.lines.map((line) => ({
              productId: line.productId,
              gradeId: line.gradeId ?? null,
              quantity: line.quantity,
              unitId: line.unitId,
            })),
          },
        },
      });
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'inquiry.create', entityType: 'inquiry', entityId: created.id, summary: created.number });
    return { id: created.id, number: created.number };
  }

  async inquiryRules(companyId: string, id: string) {
    const row = await this.inquiry(companyId, id);
    if (!row.destinationCountryId) return { evaluated: false, items: [] as Array<{ id: string; note: string | null }> };
    const productIds = row.lines.map((line) => line.productId);
    const items = await this.prisma.destinationRule.findMany({
      where: { countryId: row.destinationCountryId, productId: { in: productIds }, product: { companyId } },
    });
    return { evaluated: true, items: items.map((rule) => ({ id: rule.id, note: rule.note })) };
  }

  async addComparison(actor: AuthUser, input: { inquiryLineId: string; supplierPartyId: string; price: string; currencyCode: string }) {
    const line = await this.prisma.inquiryLine.findFirst({ where: { id: input.inquiryLineId, inquiry: { companyId: actor.companyId } } });
    if (!line) throw new AppError(404, 'NOT_FOUND', 'લાઇન મળી નથી.', 'That line was not found.');
    const supplier = await this.prisma.party.findFirst({
      where: { id: input.supplierPartyId, companyId: actor.companyId, roles: { some: { role: 'SUPPLIER' } } },
    });
    if (!supplier) throw new AppError(404, 'NOT_FOUND', 'સપ્લાયર મળ્યો નથી.', 'That supplier was not found.');
    const row = await this.prisma.comparison.create({
      data: { inquiryLineId: line.id, supplierPartyId: supplier.id, price: input.price, currencyCode: input.currencyCode },
    });
    return { id: row.id, price: moneyText(row.price), currencyCode: row.currencyCode, converted: null };
  }

  async createQuotation(
    actor: AuthUser,
    input: { inquiryId: string; currencyCode: string; marginAmount?: string | null; note: string; lines: Array<LineInput & { price: string }>; costs: Array<{ label: string; amount: string }> },
  ) {
    const inquiry = await this.inquiry(actor.companyId, input.inquiryId);
    for (const line of input.lines) await requireGoods(this.prisma, actor.companyId, line);
    const margin = input.marginAmount ? parseMoney(input.marginAmount) : null;
    const created = await this.prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, 'quotation');
      return tx.quotation.create({
        data: {
          companyId: actor.companyId,
          number,
          inquiryId: inquiry.id,
          currencyCode: input.currencyCode,
          marginAmount: margin,
          note: input.note,
          lines: { create: input.lines.map((line) => ({ productId: line.productId, quantity: line.quantity, unitId: line.unitId, price: line.price })) },
          costs: { create: input.costs.map((cost) => ({ label: cost.label, amount: cost.amount })) },
        },
      });
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'quotation.create', entityType: 'quotation', entityId: created.id, summary: created.number });
    return this.quotation(actor, created.id);
  }

  async quotation(actor: AuthUser, id: string) {
    const row = await this.prisma.quotation.findFirst({
      where: { id, companyId: actor.companyId },
      include: { lines: true, costs: true },
    });
    if (!row) throw new AppError(404, 'NOT_FOUND', 'અવતરણ મળ્યું નથી.', 'That quotation was not found.');
    return {
      id: row.id,
      number: row.number,
      inquiryId: row.inquiryId,
      currencyCode: row.currencyCode,
      note: row.note,
      lines: row.lines.map((line) => ({ id: line.id, productId: line.productId, quantity: line.quantity.toString(), price: moneyText(line.price) })),
      costs: row.costs.map((cost) => ({ id: cost.id, label: cost.label, amount: moneyText(cost.amount) })),
      ...this.margin(actor, row.marginAmount),
      posted: false,
    };
  }

  async createProforma(actor: AuthUser, quotationId: string) {
    const quotation = await this.prisma.quotation.findFirst({ where: { id: quotationId, companyId: actor.companyId } });
    if (!quotation) throw new AppError(404, 'NOT_FOUND', 'અવતરણ મળ્યું નથી.', 'That quotation was not found.');
    const created = await this.prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, 'proforma');
      return tx.proforma.create({ data: { companyId: actor.companyId, number, quotationId: quotation.id } });
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'proforma.create', entityType: 'proforma', entityId: created.id, summary: created.number });
    return { id: created.id, number: created.number, language: 'en' as const };
  }

  async createOrder(
    actor: AuthUser,
    input: { proformaId: string; incotermCode: string; paymentTermId: string; customTermNote?: string | null; currencyCode: string; confirmationNote: string; supplyPath: SupplyPath },
  ) {
    if (!INCOTERMS_2020.includes(input.incotermCode as (typeof INCOTERMS_2020)[number])) {
      throw new AppError(400, 'VALIDATION', 'Incoterm યાદીમાંથી પસંદ કરો.', 'Choose an Incoterm from the list.');
    }
    const proforma = await this.prisma.proforma.findFirst({ where: { id: input.proformaId, companyId: actor.companyId } });
    if (!proforma) throw new AppError(409, 'STEP_REQUIRED', 'પહેલાં proforma જોઈએ. પગલું છોડાતું નથી.', 'A proforma is required first. A step cannot be skipped.');
    const term = await this.prisma.paymentTerm.findFirst({ where: { id: input.paymentTermId, audience: 'BUYER' } });
    if (!term) throw new AppError(404, 'NOT_FOUND', 'ખરીદદારની શરત મળી નથી.', 'That buyer term was not found.');
    if (term.code === 'CUSTOM' && !input.customTermNote) {
      throw new AppError(400, 'VALIDATION', 'Custom પર વર્ણન લખો.', 'Custom needs a description.');
    }
    const created = await this.prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, 'sales_order');
      return tx.salesOrder.create({
        data: {
          companyId: actor.companyId,
          number,
          proformaId: proforma.id,
          incotermCode: input.incotermCode,
          paymentTermId: term.id,
          customTermNote: input.customTermNote ?? null,
          currencyCode: input.currencyCode,
          confirmationNote: input.confirmationNote,
          supplyPath: input.supplyPath,
        },
      });
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'sales_order.create', entityType: 'salesOrder', entityId: created.id, summary: `${created.number} ${created.supplyPath}` });
    return { id: created.id, number: created.number, supplyPath: created.supplyPath, incotermCode: created.incotermCode, currencyCode: created.currencyCode, rateApplied: null, ledgerPosted: false };
  }

  async orders(companyId: string) {
    const items = await this.prisma.salesOrder.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' } });
    return { items: items.map((row) => ({ id: row.id, number: row.number, supplyPath: row.supplyPath, incotermCode: row.incotermCode, currencyCode: row.currencyCode, ledgerPosted: false })) };
  }

  async conversations(companyId: string, partyId: string) {
    const party = await this.prisma.party.findFirst({ where: { id: partyId, companyId } });
    if (!party) throw new AppError(404, 'NOT_FOUND', 'પક્ષ મળ્યો નથી.', 'That party was not found.');
    const items = await this.prisma.conversation.findMany({ where: { partyId: party.id }, orderBy: { createdAt: 'desc' } });
    return { items };
  }

  async addConversation(actor: AuthUser, input: { partyId: string; note: string }) {
    const party = await this.prisma.party.findFirst({ where: { id: input.partyId, companyId: actor.companyId } });
    if (!party) throw new AppError(404, 'NOT_FOUND', 'પક્ષ મળ્યો નથી.', 'That party was not found.');
    return this.prisma.conversation.create({ data: { partyId: party.id, authorId: actor.id, note: input.note } });
  }

  async addFollowUp(actor: AuthUser, input: { partyId: string; dueOn: string; note: string }) {
    const party = await this.prisma.party.findFirst({ where: { id: input.partyId, companyId: actor.companyId } });
    if (!party) throw new AppError(404, 'NOT_FOUND', 'પક્ષ મળ્યો નથી.', 'That party was not found.');
    return this.prisma.followUp.create({ data: { partyId: party.id, dueOn: new Date(input.dueOn), note: input.note } });
  }

  async followUps(companyId: string) {
    const items = await this.prisma.followUp.findMany({ where: { party: { companyId } }, include: { party: true }, orderBy: { dueOn: 'asc' } });
    return { items: items.map((row) => ({ id: row.id, partyName: row.party.name, dueOn: row.dueOn.toISOString().slice(0, 10), note: row.note, done: row.done })) };
  }
}
