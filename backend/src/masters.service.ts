import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type BuyerKind, type PartyRoleKind, type SupplierSource, type WarehouseKind } from '@prisma/client';
import { AuditService } from './audit.service';
import { AppError } from './errors';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

function isUnique(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

type PartyInput = {
  name?: string;
  roles?: PartyRoleKind[];
  supplierSource?: SupplierSource | null;
  buyerKind?: BuyerKind | null;
  active?: boolean;
};

@Injectable()
export class MastersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private presentParty(party: {
    id: string;
    name: string;
    active: boolean;
    supplierSource: SupplierSource | null;
    buyerKind: BuyerKind | null;
    roles: Array<{ role: PartyRoleKind }>;
    contacts: Array<{ id: string; name: string; phone: string | null; email: string | null }>;
    addresses: Array<{ id: string; line: string; city: string | null; countryId: string | null }>;
  }) {
    return {
      id: party.id,
      name: party.name,
      active: party.active,
      roles: party.roles.map((role) => role.role),
      supplierSource: party.supplierSource,
      buyerKind: party.buyerKind,
      taxCategory: null,
      contacts: party.contacts,
      addresses: party.addresses,
    };
  }

  private partyInclude = { roles: true, contacts: true, addresses: true } as const;

  private assertRoleFields(roles: PartyRoleKind[], source: SupplierSource | null | undefined, buyerKind: BuyerKind | null | undefined) {
    if (!roles.includes('SUPPLIER') && source) {
      throw new AppError(400, 'VALIDATION', 'સ્ત્રોત ફક્ત સપ્લાયર પર લખાય.', 'A source is only stored on a supplier.');
    }
    if (!roles.includes('BUYER') && buyerKind) {
      throw new AppError(400, 'VALIDATION', 'ખરીદદારનો પ્રકાર ફક્ત ખરીદદાર પર લખાય.', 'A buyer kind is only stored on a buyer.');
    }
  }

  async parties(companyId: string) {
    const items = await this.prisma.party.findMany({
      where: { companyId },
      include: this.partyInclude,
      orderBy: { name: 'asc' },
    });
    return { items: items.map((party) => this.presentParty(party)) };
  }

  async party(companyId: string, id: string) {
    const party = await this.prisma.party.findFirst({ where: { id, companyId }, include: this.partyInclude });
    if (!party) throw new AppError(404, 'NOT_FOUND', 'પક્ષ મળ્યો નથી.', 'That party was not found.');
    return this.presentParty(party);
  }

  async createParty(actor: AuthUser, input: { name: string; roles: PartyRoleKind[]; supplierSource?: SupplierSource | null; buyerKind?: BuyerKind | null }) {
    this.assertRoleFields(input.roles, input.supplierSource, input.buyerKind);
    const party = await this.prisma.party.create({
      data: {
        companyId: actor.companyId,
        name: input.name,
        supplierSource: input.roles.includes('SUPPLIER') ? input.supplierSource ?? null : null,
        buyerKind: input.roles.includes('BUYER') ? input.buyerKind ?? null : null,
        roles: { create: input.roles.map((role) => ({ role })) },
      },
      include: this.partyInclude,
    });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'party.create',
      entityType: 'party',
      entityId: party.id,
      summary: `Party ${party.name} roles ${input.roles.join(',')}`,
    });
    return this.presentParty(party);
  }

  async updateParty(actor: AuthUser, id: string, input: PartyInput) {
    const current = await this.party(actor.companyId, id);
    const roles = (input.roles ?? current.roles) as PartyRoleKind[];
    const supplierSource = input.supplierSource === undefined ? (current.supplierSource as SupplierSource | null) : input.supplierSource;
    const buyerKind = input.buyerKind === undefined ? (current.buyerKind as BuyerKind | null) : input.buyerKind;
    this.assertRoleFields(roles, supplierSource, buyerKind);
    await this.prisma.$transaction(async (tx) => {
      if (input.roles) {
        await tx.partyRole.deleteMany({ where: { partyId: id } });
        await tx.partyRole.createMany({ data: input.roles.map((role) => ({ partyId: id, role })) });
      }
      await tx.party.update({
        where: { id },
        data: {
          name: input.name,
          active: input.active,
          supplierSource: roles.includes('SUPPLIER') ? supplierSource : null,
          buyerKind: roles.includes('BUYER') ? buyerKind : null,
        },
      });
      await this.audit.append(tx, {
        actorId: actor.id,
        action: input.active === false ? 'party.deactivate' : 'party.update',
        entityType: 'party',
        entityId: id,
        summary: input.active === false ? 'Party deactivated' : 'Party updated',
      });
    });
    return this.party(actor.companyId, id);
  }

  async addContact(actor: AuthUser, partyId: string, input: { name: string; phone?: string | null; email?: string | null }) {
    await this.party(actor.companyId, partyId);
    const contact = await this.prisma.partyContact.create({
      data: { partyId, name: input.name, phone: input.phone ?? null, email: input.email ?? null },
    });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'party.contact',
      entityType: 'party',
      entityId: partyId,
      summary: 'Contact added',
    });
    return contact;
  }

  async addAddress(actor: AuthUser, partyId: string, input: { line: string; city?: string | null; countryId?: string | null }) {
    await this.party(actor.companyId, partyId);
    if (input.countryId) {
      const country = await this.prisma.country.findUnique({ where: { id: input.countryId } });
      if (!country) throw new AppError(404, 'NOT_FOUND', 'દેશ મળ્યો નથી.', 'That country was not found.');
    }
    const address = await this.prisma.partyAddress.create({
      data: { partyId, line: input.line, city: input.city ?? null, countryId: input.countryId ?? null },
    });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: 'party.address',
      entityType: 'party',
      entityId: partyId,
      summary: 'Address added',
    });
    return address;
  }

  async products(companyId: string) {
    const items = await this.prisma.product.findMany({
      where: { companyId },
      orderBy: { nameEn: 'asc' },
      include: { grades: true, varieties: true },
    });
    return {
      items: items.map((product) => ({
        id: product.id,
        nameEn: product.nameEn,
        nameGu: product.nameGu,
        hsn: product.hsn,
        active: product.active,
        grades: product.grades,
        varieties: product.varieties,
      })),
      hsnPolicy: 'PENDING' as const,
    };
  }

  async createProduct(actor: AuthUser, input: { nameEn: string; nameGu: string }) {
    try {
      const product = await this.prisma.product.create({
        data: { companyId: actor.companyId, nameEn: input.nameEn, nameGu: input.nameGu, hsn: null },
      });
      await this.audit.append(this.prisma, {
        actorId: actor.id,
        action: 'product.create',
        entityType: 'product',
        entityId: product.id,
        summary: `Product ${product.nameEn}`,
      });
      return { id: product.id, nameEn: product.nameEn, nameGu: product.nameGu, hsn: null };
    } catch (error) {
      if (isUnique(error)) throw new AppError(409, 'DUPLICATE', 'આ માલ પહેલેથી છે.', 'That product is already on the list.');
      throw error;
    }
  }

  async setActive(actor: AuthUser, kind: 'product' | 'unit' | 'pack' | 'warehouse' | 'grade' | 'variety' | 'country', id: string, active: boolean) {
    const map = {
      product: this.prisma.product,
      unit: this.prisma.unit,
      pack: this.prisma.pack,
      warehouse: this.prisma.warehouse,
      grade: this.prisma.grade,
      variety: this.prisma.variety,
      country: this.prisma.country,
    } as const;
    const row = await (map[kind] as { update: (args: unknown) => Promise<{ id: string }> }).update({ where: { id }, data: { active } });
    await this.audit.append(this.prisma, {
      actorId: actor.id,
      action: `${kind}.${active ? 'activate' : 'deactivate'}`,
      entityType: kind,
      entityId: id,
      summary: active ? 'Activated' : 'Deactivated',
    });
    return { id: row.id, active };
  }

  async grades(companyId: string) {
    const items = await this.prisma.grade.findMany({ where: { product: { companyId } }, include: { product: true }, orderBy: { name: 'asc' } });
    return { items: items.map((grade) => ({ id: grade.id, name: grade.name, productId: grade.productId, productNameEn: grade.product.nameEn, active: grade.active })) };
  }

  async createGrade(actor: AuthUser, input: { productId: string; name: string }) {
    const product = await this.prisma.product.findFirst({ where: { id: input.productId, companyId: actor.companyId } });
    if (!product) throw new AppError(404, 'NOT_FOUND', 'માલ મળ્યો નથી.', 'That product was not found.');
    const grade = await this.prisma.grade.create({ data: { productId: product.id, name: input.name } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'grade.create', entityType: 'grade', entityId: grade.id, summary: `Grade ${grade.name}` });
    return grade;
  }

  async varieties(companyId: string) {
    const items = await this.prisma.variety.findMany({ where: { product: { companyId } }, include: { product: true }, orderBy: { name: 'asc' } });
    return { items: items.map((variety) => ({ id: variety.id, name: variety.name, productId: variety.productId, productNameEn: variety.product.nameEn, active: variety.active })) };
  }

  async createVariety(actor: AuthUser, input: { productId: string; name: string }) {
    const product = await this.prisma.product.findFirst({ where: { id: input.productId, companyId: actor.companyId } });
    if (!product) throw new AppError(404, 'NOT_FOUND', 'માલ મળ્યો નથી.', 'That product was not found.');
    const variety = await this.prisma.variety.create({ data: { productId: product.id, name: input.name } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'variety.create', entityType: 'variety', entityId: variety.id, summary: `Variety ${variety.name}` });
    return variety;
  }

  async units(companyId: string) {
    return { items: await this.prisma.unit.findMany({ where: { companyId }, orderBy: { name: 'asc' } }) };
  }

  async createUnit(actor: AuthUser, name: string) {
    const unit = await this.prisma.unit.create({ data: { companyId: actor.companyId, name } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'unit.create', entityType: 'unit', entityId: unit.id, summary: `Unit ${name}` });
    return unit;
  }

  async packs(companyId: string) {
    return { items: await this.prisma.pack.findMany({ where: { companyId }, orderBy: { name: 'asc' } }) };
  }

  async createPack(actor: AuthUser, name: string) {
    const pack = await this.prisma.pack.create({ data: { companyId: actor.companyId, name } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'pack.create', entityType: 'pack', entityId: pack.id, summary: `Pack ${name}` });
    return pack;
  }

  async warehouses(companyId: string) {
    return { items: await this.prisma.warehouse.findMany({ where: { companyId }, orderBy: { name: 'asc' } }), namesPolicy: 'PENDING' as const };
  }

  async createWarehouse(actor: AuthUser, input: { name: string; kind: WarehouseKind }) {
    const warehouse = await this.prisma.warehouse.create({ data: { companyId: actor.companyId, ...input } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'warehouse.create', entityType: 'warehouse', entityId: warehouse.id, summary: `Warehouse ${warehouse.kind}` });
    return warehouse;
  }

  async terms() {
    const items = await this.prisma.paymentTerm.findMany({ orderBy: [{ audience: 'asc' }, { code: 'asc' }] });
    return { items, percentages: 'PENDING' as const };
  }

  async incoterms() {
    const items = await this.prisma.incoterm.findMany({ orderBy: { code: 'asc' } });
    return { items, defaultCode: null, source: 'INCOTERMS_2020' as const };
  }

  async countries() {
    return { items: await this.prisma.country.findMany({ orderBy: { nameEn: 'asc' } }) };
  }

  async createCountry(actor: AuthUser, input: { nameEn: string; nameGu: string; marketGroup: string }) {
    const country = await this.prisma.country.create({ data: input });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'country.create', entityType: 'country', entityId: country.id, summary: `Country ${country.nameEn}` });
    return country;
  }

  async rules(companyId: string) {
    const items = await this.prisma.destinationRule.findMany({ where: { product: { companyId } }, include: { product: true, country: true } });
    return {
      items: items.map((rule) => ({
        id: rule.id,
        productId: rule.productId,
        productNameEn: rule.product.nameEn,
        countryId: rule.countryId,
        countryNameEn: rule.country.nameEn,
        note: rule.note,
        documents: [] as string[],
      })),
    };
  }

  async createRule(actor: AuthUser, input: { productId: string; countryId: string; note?: string | null }) {
    const product = await this.prisma.product.findFirst({ where: { id: input.productId, companyId: actor.companyId } });
    if (!product) throw new AppError(404, 'NOT_FOUND', 'માલ મળ્યો નથી.', 'That product was not found.');
    const country = await this.prisma.country.findUnique({ where: { id: input.countryId } });
    if (!country) throw new AppError(404, 'NOT_FOUND', 'દેશ મળ્યો નથી.', 'That country was not found.');
    const rule = await this.prisma.destinationRule.create({ data: { productId: product.id, countryId: country.id, note: input.note ?? null } });
    await this.audit.append(this.prisma, { actorId: actor.id, action: 'rule.create', entityType: 'destinationRule', entityId: rule.id, summary: 'Destination rule saved' });
    return { ...rule, documents: [] as string[] };
  }

  async search(companyId: string, q: string) {
    const needle = q.trim();
    if (!needle) return { parties: [], products: [], orders: [] };
    const [parties, products, orders] = await Promise.all([
      this.prisma.party.findMany({
        where: { companyId, active: true, name: { contains: needle, mode: 'insensitive' } },
        take: 8,
        orderBy: { name: 'asc' },
      }),
      this.prisma.product.findMany({
        where: {
          companyId,
          active: true,
          OR: [
            { nameEn: { contains: needle, mode: 'insensitive' } },
            { nameGu: { contains: needle, mode: 'insensitive' } },
          ],
        },
        take: 8,
        orderBy: { nameEn: 'asc' },
      }),
      this.prisma.salesOrder.findMany({
        where: { companyId, number: { contains: needle, mode: 'insensitive' } },
        take: 8,
        orderBy: { number: 'asc' },
      }),
    ]);
    return {
      parties: parties.map((party) => ({ id: party.id, name: party.name, kind: 'party' as const })),
      products: products.map((product) => ({ id: product.id, nameEn: product.nameEn, nameGu: product.nameGu, kind: 'product' as const })),
      orders: orders.map((order) => ({ id: order.id, number: order.number, kind: 'order' as const })),
    };
  }
}
