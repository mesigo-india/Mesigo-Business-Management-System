import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { moneyText } from './money';
import { allocateNumber } from './numbers';
import { requireGoods } from './ownership';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

type NeedInput = {
  productId: string;
  gradeId?: string | null;
  quantity: string;
  unitId: string;
  salesOrderId?: string | null;
  note: string;
};

type QuoteInput = {
  supplierPartyId: string;
  productId: string;
  gradeId?: string | null;
  unitId: string;
  price: string;
  currencyCode: string;
  qualityNote: string;
  paymentTermId: string;
  customTermNote?: string | null;
};

type OrderInput = {
  path: 'BACK_TO_BACK' | 'STOCK';
  salesOrderId?: string | null;
  supplierPartyId: string;
  productId: string;
  gradeId?: string | null;
  quantity: string;
  unitId: string;
  price: string;
  currencyCode: string;
  paymentTermId: string;
  customTermNote?: string | null;
  note: string;
  extraProductIds?: string[];
};

@Injectable()
export class PurchaseService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async needs(companyId: string) {
    const items = await this.prisma.purchaseNeed.findMany({
      where: { companyId },
      include: { product: true },
      orderBy: { createdAt: 'desc' },
    });
    return { items: items.map((row) => ({ id: row.id, productName: row.product.nameEn, quantity: row.quantity.toString(), note: row.note })) };
  }

  async createNeed(actor: AuthUser, input: NeedInput) {
    await requireGoods(this.prisma, actor.companyId, input);
    if (input.salesOrderId) {
      const order = await this.prisma.salesOrder.findFirst({ where: { id: input.salesOrderId, companyId: actor.companyId } });
      if (!order) throw new AppError(404, 'NOT_FOUND', 'Sales order મળ્યો નથી.', 'That sales order was not found.');
    }
    const created = await this.prisma.purchaseNeed.create({
      data: {
        companyId: actor.companyId,
        productId: input.productId,
        gradeId: input.gradeId ?? null,
        quantity: input.quantity,
        unitId: input.unitId,
        salesOrderId: input.salesOrderId ?? null,
        note: input.note,
      },
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'purchase.need', entityType: 'purchase_need', entityId: created.id, summary: input.note });
    return { id: created.id };
  }

  private async supplier(companyId: string, id: string) {
    const party = await this.prisma.party.findFirst({
      where: { id, companyId, active: true, roles: { some: { role: 'SUPPLIER' } } },
    });
    if (!party) throw new AppError(404, 'NOT_FOUND', 'સપ્લાયર મળ્યો નથી.', 'That supplier was not found.');
    return party;
  }

  private async supplierTerm(id: string, customTermNote?: string | null) {
    const term = await this.prisma.paymentTerm.findFirst({ where: { id, audience: 'SUPPLIER' } });
    if (!term) throw new AppError(400, 'VALIDATION', 'સપ્લાયરની ચુકવણી શરત પસંદ કરો.', 'Choose a supplier payment term.');
    if (term.code === 'CUSTOM' && !customTermNote) {
      throw new AppError(400, 'VALIDATION', 'કસ્ટમ શરતની નોંધ લખો.', 'Write a note for the custom term.');
    }
    return term;
  }

  async quotes(companyId: string) {
    const items = await this.prisma.supplierQuote.findMany({
      where: { companyId },
      include: { supplier: true, product: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: items.map((row) => ({
        id: row.id,
        supplierName: row.supplier.name,
        productName: row.product.nameEn,
        price: moneyText(row.price),
        currencyCode: row.currencyCode,
        qualityNote: row.qualityNote,
        converted: null,
      })),
    };
  }

  async createQuote(actor: AuthUser, input: QuoteInput) {
    await this.supplier(actor.companyId, input.supplierPartyId);
    await this.supplierTerm(input.paymentTermId, input.customTermNote);
    await requireGoods(this.prisma, actor.companyId, input);
    const created = await this.prisma.supplierQuote.create({
      data: {
        companyId: actor.companyId,
        supplierPartyId: input.supplierPartyId,
        productId: input.productId,
        gradeId: input.gradeId ?? null,
        unitId: input.unitId,
        price: input.price,
        currencyCode: input.currencyCode,
        qualityNote: input.qualityNote,
        paymentTermId: input.paymentTermId,
        customTermNote: input.customTermNote ?? null,
      },
    });
    return { id: created.id, converted: null };
  }

  async compare(companyId: string, productId: string, unitId: string, gradeId?: string) {
    const items = await this.prisma.supplierQuote.findMany({
      where: { companyId, productId, unitId, gradeId: gradeId || null },
      include: { supplier: true },
      orderBy: { price: 'asc' },
    });
    return {
      productId,
      unitId,
      gradeId: gradeId || null,
      converted: null,
      items: items.map((row) => ({
        id: row.id,
        supplierName: row.supplier.name,
        price: moneyText(row.price),
        currencyCode: row.currencyCode,
        qualityNote: row.qualityNote,
        converted: null,
      })),
    };
  }

  async orders(companyId: string) {
    const items = await this.prisma.purchaseOrder.findMany({
      where: { companyId },
      include: { supplier: true, product: true, paymentTerm: true },
      orderBy: { createdAt: 'desc' },
    });
    return { items: items.map((row) => this.present(row)) };
  }

  private present(row: {
    id: string;
    number: string;
    path: string;
    salesOrderId: string | null;
    price: Prisma.Decimal;
    currencyCode: string;
    supplier: { name: string; supplierSource: string | null };
    product: { nameEn: string };
    paymentTerm: { code: string };
  }) {
    return {
      id: row.id,
      number: row.number,
      path: row.path,
      salesOrderId: row.salesOrderId,
      supplierName: row.supplier.name,
      productName: row.product.nameEn,
      price: moneyText(row.price),
      currencyCode: row.currencyCode,
      paymentTermCode: row.paymentTerm.code,
      taxCategory: null,
      taxRate: null,
      journalId: null,
      posted: false,
    };
  }

  async createOrder(actor: AuthUser, input: OrderInput) {
    if (input.extraProductIds && input.extraProductIds.length > 0) {
      throw new AppError(
        409,
        'POLICY_PENDING',
        'એક ખરીદ ઓર્ડરમાં અનેક માલ ત્યારે જ, જ્યારે તે નીતિ મંજૂર થાય.',
        'One purchase order cannot cover several products until that policy is approved.',
      );
    }
    if (input.path === 'BACK_TO_BACK' && !input.salesOrderId) {
      throw new AppError(409, 'STEP_REQUIRED', 'વેચાણ માટેની ખરીદ sales order સાથે જોડાય.', 'A back-to-back purchase must link a sales order.');
    }
    if (input.path === 'STOCK' && input.salesOrderId) {
      throw new AppError(400, 'VALIDATION', 'સ્ટોક ખરીદ sales order સાથે જોડાતી નથી.', 'A stock purchase stays unlinked.');
    }
    const supplier = await this.supplier(actor.companyId, input.supplierPartyId);
    const term = await this.supplierTerm(input.paymentTermId, input.customTermNote);
    await requireGoods(this.prisma, actor.companyId, input);
    if (input.salesOrderId) {
      const order = await this.prisma.salesOrder.findFirst({ where: { id: input.salesOrderId, companyId: actor.companyId } });
      if (!order) throw new AppError(404, 'NOT_FOUND', 'Sales order મળ્યો નથી.', 'That sales order was not found.');
    }
    const created = await this.prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, 'purchase_order');
      return tx.purchaseOrder.create({
        data: {
          companyId: actor.companyId,
          number,
          path: input.path,
          salesOrderId: input.salesOrderId ?? null,
          supplierPartyId: supplier.id,
          paymentTermId: term.id,
          customTermNote: input.customTermNote ?? null,
          productId: input.productId,
          gradeId: input.gradeId ?? null,
          quantity: input.quantity,
          unitId: input.unitId,
          price: input.price,
          currencyCode: input.currencyCode,
          note: input.note,
        },
        include: { supplier: true, product: true, paymentTerm: true },
      });
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'purchase.order', entityType: 'purchase_order', entityId: created.id, summary: created.number });
    return this.present(created);
  }

  async createBill(actor: AuthUser, input: { purchaseOrderId: string; note: string }) {
    const order = await this.prisma.purchaseOrder.findFirst({ where: { id: input.purchaseOrderId, companyId: actor.companyId } });
    if (!order) throw new AppError(404, 'NOT_FOUND', 'ખરીદ ઓર્ડર મળ્યો નથી.', 'That purchase order was not found.');
    const created = await this.prisma.$transaction(async (tx) => {
      const number = await allocateNumber(tx, 'purchase_bill');
      return tx.purchaseBill.create({
        data: { companyId: actor.companyId, number, purchaseOrderId: order.id, note: input.note, status: 'DRAFT', journalId: null },
      });
    });
    return { id: created.id, number: created.number, status: 'DRAFT', journalId: null, posted: false };
  }

  async createExpense(actor: AuthUser, input: { purchaseBillId?: string | null; label: string; amount: string; currencyCode: string; note: string }) {
    const created = await this.prisma.purchaseExpense.create({
      data: {
        companyId: actor.companyId,
        purchaseBillId: input.purchaseBillId ?? null,
        label: input.label,
        amount: input.amount,
        currencyCode: input.currencyCode,
        note: input.note,
        status: 'DRAFT',
        journalId: null,
      },
    });
    return { id: created.id, status: 'DRAFT', journalId: null, posted: false, label: created.label };
  }
}
