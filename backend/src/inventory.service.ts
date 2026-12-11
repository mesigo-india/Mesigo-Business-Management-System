import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { allocateNumber } from './numbers';
import { requireGoods, requireWarehouse } from './ownership';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

function positive(quantity: string) {
  const amount = new Prisma.Decimal(quantity);
  if (amount.lte(0)) throw new AppError(400, 'VALIDATION', 'જથ્થો શૂન્યથી વધુ હોવો જોઈએ.', 'Quantity must be greater than zero.');
  return amount;
}

@Injectable()
export class InventoryService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private async onHand(lotId: string, warehouseId: string) {
    const moves = await this.prisma.stockMove.findMany({ where: { lotId, warehouseId } });
    return moves.reduce(
      (sum, move) => (move.kind === 'RECEIPT' ? sum.plus(move.quantity) : sum.minus(move.quantity)),
      new Prisma.Decimal(0),
    );
  }

  private async reserved(lotId: string, warehouseId: string) {
    const rows = await this.prisma.reservation.findMany({ where: { lotId, warehouseId, active: true } });
    return rows.reduce((sum, row) => sum.plus(row.quantity), new Prisma.Decimal(0));
  }

  async stock(companyId: string) {
    const moves = await this.prisma.stockMove.findMany({
      where: { companyId },
      include: { lot: { include: { product: true } }, warehouse: true },
    });
    const rows = new Map<string, { lotId: string; lotCode: string; warehouseId: string; warehouseName: string; warehouseKind: string; productName: string; quantity: Prisma.Decimal }>();
    for (const move of moves) {
      const key = `${move.lotId}:${move.warehouseId}`;
      const current = rows.get(key) ?? {
        lotId: move.lotId,
        lotCode: move.lot.code,
        warehouseId: move.warehouseId,
        warehouseName: move.warehouse.name,
        warehouseKind: move.warehouse.kind,
        productName: move.lot.product.nameEn,
        quantity: new Prisma.Decimal(0),
      };
      current.quantity = move.kind === 'RECEIPT' ? current.quantity.plus(move.quantity) : current.quantity.minus(move.quantity);
      rows.set(key, current);
    }
    return {
      valuation: 'POLICY_PENDING' as const,
      items: [...rows.values()]
        .filter((row) => !row.quantity.isZero())
        .map((row) => ({
          lotId: row.lotId,
          lotCode: row.lotCode,
          warehouseId: row.warehouseId,
          warehouseName: row.warehouseName,
          warehouseKind: row.warehouseKind,
          productName: row.productName,
          quantity: row.quantity.toFixed(3),
        })),
    };
  }

  async receive(
    actor: AuthUser,
    input: { warehouseId: string; productId: string; gradeId?: string | null; unitId: string; quantity: string; lotCode?: string; purchaseOrderId?: string | null; note: string },
  ) {
    const quantity = positive(input.quantity);
    const warehouse = await requireWarehouse(this.prisma, actor.companyId, input.warehouseId);
    await requireGoods(this.prisma, actor.companyId, input);
    if (input.purchaseOrderId) {
      const order = await this.prisma.purchaseOrder.findFirst({ where: { id: input.purchaseOrderId, companyId: actor.companyId } });
      if (!order) throw new AppError(404, 'NOT_FOUND', 'ખરીદ ઓર્ડર મળ્યો નથી.', 'That purchase order was not found.');
    }
    const created = await this.prisma.$transaction(async (tx) => {
      const code = input.lotCode ?? (await allocateNumber(tx, 'goods_receipt'));
      let lot = await tx.lot.findUnique({ where: { companyId_code: { companyId: actor.companyId, code } } });
      if (lot && (lot.productId !== input.productId || lot.unitId !== input.unitId)) {
        throw new AppError(400, 'VALIDATION', 'આ લોટ બીજા માલનો છે.', 'This lot belongs to another product.');
      }
      if (!lot) {
        lot = await tx.lot.create({
          data: {
            companyId: actor.companyId,
            code,
            productId: input.productId,
            gradeId: input.gradeId ?? null,
            unitId: input.unitId,
          },
        });
      }
      return tx.stockMove.create({
        data: {
          companyId: actor.companyId,
          lotId: lot.id,
          warehouseId: warehouse.id,
          kind: 'RECEIPT',
          quantity,
          purchaseOrderId: input.purchaseOrderId ?? null,
          note: input.note,
        },
      });
    });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'stock.receipt', entityType: 'stock_move', entityId: created.id, summary: input.note });
    return { id: created.id, lotId: created.lotId, quantity: quantity.toFixed(3) };
  }

  async issue(actor: AuthUser, input: { lotId: string; warehouseId: string; quantity: string; note: string }) {
    const quantity = positive(input.quantity);
    const lot = await this.prisma.lot.findFirst({ where: { id: input.lotId, companyId: actor.companyId } });
    if (!lot) throw new AppError(404, 'NOT_FOUND', 'લોટ મળ્યો નથી.', 'That lot was not found.');
    await requireWarehouse(this.prisma, actor.companyId, input.warehouseId);
    const held = await this.onHand(lot.id, input.warehouseId);
    if (held.minus(quantity).isNegative()) {
      throw new AppError(409, 'NEGATIVE_STOCK', 'જથ્થો શૂન્યથી નીચે જઈ શકે નહીં.', 'Quantity cannot go below zero.');
    }
    const created = await this.prisma.stockMove.create({
      data: { companyId: actor.companyId, lotId: lot.id, warehouseId: input.warehouseId, kind: 'ISSUE', quantity, note: input.note },
    });
    return { id: created.id, quantity: quantity.toFixed(3) };
  }

  async reserve(actor: AuthUser, input: { lotId: string; warehouseId: string; quantity: string; note: string; salesOrderId?: string | null }) {
    const quantity = positive(input.quantity);
    const lot = await this.prisma.lot.findFirst({ where: { id: input.lotId, companyId: actor.companyId } });
    if (!lot) throw new AppError(404, 'NOT_FOUND', 'લોટ મળ્યો નથી.', 'That lot was not found.');
    await requireWarehouse(this.prisma, actor.companyId, input.warehouseId);
    if (input.salesOrderId) {
      const order = await this.prisma.salesOrder.findFirst({ where: { id: input.salesOrderId, companyId: actor.companyId } });
      if (!order) throw new AppError(404, 'NOT_FOUND', 'Sales order મળ્યો નથી.', 'That sales order was not found.');
    }
    const free = (await this.onHand(lot.id, input.warehouseId)).minus(await this.reserved(lot.id, input.warehouseId));
    if (free.minus(quantity).isNegative()) {
      throw new AppError(409, 'NEGATIVE_STOCK', 'અનામત માટે જથ્થો પૂરતો નથી.', 'There is not enough free quantity to reserve.');
    }
    const created = await this.prisma.reservation.create({
      data: {
        companyId: actor.companyId,
        lotId: lot.id,
        warehouseId: input.warehouseId,
        quantity,
        salesOrderId: input.salesOrderId ?? null,
        active: true,
      },
    });
    return { id: created.id, active: true, quantity: quantity.toFixed(3) };
  }

  async release(actor: AuthUser, id: string) {
    const row = await this.prisma.reservation.findFirst({ where: { id, companyId: actor.companyId, active: true } });
    if (!row) throw new AppError(404, 'NOT_FOUND', 'અનામત મળી નથી.', 'That reservation was not found.');
    await this.prisma.reservation.update({ where: { id: row.id }, data: { active: false } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'stock.release', entityType: 'reservation', entityId: row.id, summary: 'released' });
    return { id: row.id, active: false };
  }

  async transfer(actor: AuthUser, input: { lotId: string; fromWarehouseId: string; toWarehouseId: string; quantity: string; note: string }) {
    if (input.fromWarehouseId === input.toWarehouseId) {
      throw new AppError(400, 'VALIDATION', 'સ્થાન બદલવા બે અલગ વેરહાઉસ જોઈએ.', 'A move needs two different warehouses.');
    }
    const quantity = positive(input.quantity);
    const lot = await this.prisma.lot.findFirst({ where: { id: input.lotId, companyId: actor.companyId } });
    if (!lot) throw new AppError(404, 'NOT_FOUND', 'લોટ મળ્યો નથી.', 'That lot was not found.');
    await requireWarehouse(this.prisma, actor.companyId, input.fromWarehouseId);
    await requireWarehouse(this.prisma, actor.companyId, input.toWarehouseId);
    const held = await this.onHand(lot.id, input.fromWarehouseId);
    if (held.minus(quantity).isNegative()) {
      throw new AppError(409, 'NEGATIVE_STOCK', 'જથ્થો શૂન્યથી નીચે જઈ શકે નહીં.', 'Quantity cannot go below zero.');
    }
    await this.prisma.$transaction([
      this.prisma.stockMove.create({
        data: { companyId: actor.companyId, lotId: lot.id, warehouseId: input.fromWarehouseId, kind: 'ISSUE', quantity, note: input.note },
      }),
      this.prisma.stockMove.create({
        data: { companyId: actor.companyId, lotId: lot.id, warehouseId: input.toWarehouseId, kind: 'RECEIPT', quantity, note: input.note },
      }),
    ]);
    return { moved: true };
  }
}
