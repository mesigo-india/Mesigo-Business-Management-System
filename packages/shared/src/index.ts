import { z } from 'zod';

export const LANGUAGES = ['gu', 'en'] as const;
export const THEMES = ['light', 'dark'] as const;
export const ROLE_CODES = ['admin', 'trade', 'accounts'] as const;
export const REGISTRATION_KINDS = ['PAN', 'GSTIN', 'IEC', 'AD_CODE', 'LUT', 'INCORPORATION'] as const;
export const ACCOUNT_GROUPS = ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'] as const;
export const JOURNAL_KINDS = [
  'MANUAL',
  'SALE',
  'PURCHASE',
  'PAYMENT',
  'LOGISTICS',
  'TAX',
  'FX_DIFFERENCE',
  'VALUATION',
  'PROFIT',
  'OPENING',
  'HSN',
] as const;
export const TAX_CHOICES = ['LUT_WITHOUT_IGST', 'IGST_PAYABLE', 'TDS'] as const;
export const PARTY_ROLES = ['BUYER', 'SUPPLIER', 'FORWARDER', 'CHA', 'SHIPPING_LINE'] as const;
export const SUPPLIER_SOURCES = ['FARMER', 'PRODUCER', 'PROCESSOR', 'WHOLESALER', 'OTHER'] as const;
export const BUYER_KINDS = ['IMPORTER', 'DISTRIBUTOR', 'WHOLESALER', 'SUPERMARKET', 'LARGE_BUYER'] as const;
export const WAREHOUSE_KINDS = ['OWN', 'THIRD_PARTY', 'PORT'] as const;
export const INCOTERMS_2020 = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'] as const;
export const BUYER_TERM_CODES = ['ADVANCE', 'PARTIAL_ADVANCE', 'LC', 'DP', 'DA', 'CREDIT', 'CUSTOM'] as const;
export const SUPPLIER_TERM_CODES = ['ADVANCE', 'PARTIAL_PAYMENT', 'AFTER_DELIVERY', 'CREDIT', 'CUSTOM'] as const;

export const PERMISSIONS = [
  'company.read',
  'company.write',
  'registration.read',
  'registration.write',
  'users.read',
  'users.write',
  'roles.read',
  'audit.read',
  'currency.read',
  'currency.write',
  'sequence.read',
  'sequence.write',
  'margin.read',
  'account.read',
  'account.write',
  'journal.read',
  'journal.create',
  'journal.post',
  'journal.reverse',
  'ledger.read',
  'bank.read',
  'bank.write',
  'fx.read',
  'fx.write',
  'policy.read',
  'master.read',
  'master.write',
  'sales.read',
  'sales.write',
  'purchase.read',
  'purchase.write',
  'inventory.read',
  'inventory.write',
  'quality.read',
  'quality.write',
  'export.read',
  'export.write',
  'documents.read',
  'documents.write',
  'logistics.read',
  'logistics.write',
] as const;

export type Permission = (typeof PERMISSIONS)[number];
export type RoleCode = (typeof ROLE_CODES)[number];

const TRADE: Permission[] = ['company.read', 'currency.read', 'roles.read', 'policy.read', 'master.read', 'sales.read', 'sales.write', 'purchase.read', 'purchase.write', 'inventory.read', 'inventory.write', 'quality.read', 'quality.write', 'export.read', 'export.write', 'documents.read', 'documents.write', 'logistics.read', 'logistics.write'];
const ACCOUNTS: Permission[] = [
  'company.read',
  'currency.read',
  'roles.read',
  'audit.read',
  'sequence.read',
  'account.read',
  'account.write',
  'journal.read',
  'journal.create',
  'journal.post',
  'journal.reverse',
  'ledger.read',
  'bank.read',
  'bank.write',
  'fx.read',
  'fx.write',
  'policy.read',
  'master.read',
  'sales.read',
  'purchase.read',
  'inventory.read',
  'quality.read',
  'export.read',
  'documents.read',
  'logistics.read',
];

export const ROLE_GRANTS: Record<RoleCode, readonly Permission[]> = {
  admin: PERMISSIONS,
  trade: TRADE,
  accounts: ACCOUNTS,
};

export const POSTING_POLICY_KEYS = [
  'GST',
  'TDS',
  'FX',
  'VALUATION',
  'PROFIT',
  'OPENING',
  'FY',
  'HSN',
  'SALE_INVOICE',
  'PURCHASE_BILL',
  'PAYMENT',
  'LOGISTICS_COST',
  'ACCOUNT_CODE',
] as const;

export type PostingPolicyKey = (typeof POSTING_POLICY_KEYS)[number];

export const JOURNAL_KIND_POLICY: Partial<Record<(typeof JOURNAL_KINDS)[number], PostingPolicyKey>> = {
  SALE: 'SALE_INVOICE',
  PURCHASE: 'PURCHASE_BILL',
  PAYMENT: 'PAYMENT',
  LOGISTICS: 'LOGISTICS_COST',
  TAX: 'GST',
  FX_DIFFERENCE: 'FX',
  VALUATION: 'VALUATION',
  PROFIT: 'PROFIT',
  OPENING: 'OPENING',
  HSN: 'HSN',
};

export const moneyString = z.string().regex(/^(?:0|[1-9]\d*)(\.\d{1,2})?$/);
export const rateString = z.string().regex(/^(?:0|[1-9]\d*)(\.\d{1,8})?$/);

const passwordRule = z
  .string()
  .min(12)
  .max(200)
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), 'letter and digit');

export const loginSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(1).max(200),
  })
  .strict();

export const preferenceSchema = z
  .object({
    language: z.enum(LANGUAGES).optional(),
    theme: z.enum(THEMES).optional(),
  })
  .strict();

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: passwordRule,
  })
  .strict();

export const companyPatchSchema = z
  .object({
    legalName: z.string().min(1).max(200).optional(),
    city: z.string().min(1).max(80).optional(),
    state: z.string().min(1).max(80).optional(),
    country: z.string().min(1).max(80).optional(),
    addressLine: z.string().max(300).nullable().optional(),
  })
  .strict();

export const registrationPutSchema = z
  .object({
    value: z.string().max(64).nullable(),
  })
  .strict();

export const userCreateSchema = z
  .object({
    name: z.string().min(1).max(120),
    email: z.string().email(),
    password: passwordRule,
    roleCode: z.enum(ROLE_CODES),
  })
  .strict();

export const userPatchSchema = z
  .object({
    active: z.boolean().optional(),
    roleCode: z.enum(ROLE_CODES).optional(),
  })
  .strict();

export const passwordResetSchema = z
  .object({
    password: passwordRule,
  })
  .strict();

export const currencyCreateSchema = z
  .object({
    code: z.string().regex(/^[A-Z]{3}$/),
    nameGu: z.string().min(1).max(80),
    nameEn: z.string().min(1).max(80),
    minorUnits: z.number().int().min(0).max(4).default(2),
  })
  .strict();

export const currencyPatchSchema = z
  .object({
    active: z.boolean(),
  })
  .strict();

export const sequencePatchSchema = z
  .object({
    prefix: z.string().min(1).max(12).regex(/^[A-Z0-9-]+$/).optional(),
    padding: z.number().int().min(1).max(8).optional(),
    nextNumber: z.number().int().min(1).max(99999999).optional(),
  })
  .strict();

export const accountCreateSchema = z
  .object({
    group: z.enum(ACCOUNT_GROUPS),
    nameGu: z.string().min(1).max(120),
    nameEn: z.string().min(1).max(120),
  })
  .strict();

export const journalLineSchema = z
  .object({
    accountId: z.string().min(1),
    debit: moneyString,
    credit: moneyString,
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    fxCaptureId: z.string().min(1).nullable().optional(),
  })
  .strict();

export const journalCreateSchema = z
  .object({
    kind: z.enum(JOURNAL_KINDS),
    memo: z.string().min(1).max(500),
    taxChoice: z.enum(TAX_CHOICES).nullable().optional(),
    lines: z.array(journalLineSchema).min(2).max(40),
  })
  .strict();

export const journalPatchSchema = z
  .object({
    memo: z.string().min(1).max(500).optional(),
    taxChoice: z.enum(TAX_CHOICES).nullable().optional(),
    lines: z.array(journalLineSchema).min(2).max(40).optional(),
  })
  .strict();

export const postSchema = z
  .object({
    idempotencyKey: z.string().min(8).max(80),
  })
  .strict();

export const reverseSchema = z
  .object({
    reason: z.string().min(3).max(500),
    idempotencyKey: z.string().min(8).max(80),
  })
  .strict();

export const fxCaptureSchema = z
  .object({
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    rate: rateString,
    sourceName: z.string().min(1).max(120),
    capturedAt: z.string().datetime(),
  })
  .strict();

export const bankLineSchema = z
  .object({
    accountId: z.string().min(1),
    bookedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    description: z.string().min(1).max(200),
    amount: z.string().regex(/^-?(?:0|[1-9]\d*)(\.\d{1,2})?$/),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
  })
  .strict();

export const bankLinkSchema = z
  .object({
    journalLineId: z.string().min(1),
  })
  .strict();

export const partyCreateSchema = z
  .object({
    name: z.string().min(1).max(160),
    roles: z.array(z.enum(PARTY_ROLES)).min(1),
    supplierSource: z.enum(SUPPLIER_SOURCES).nullable().optional(),
    buyerKind: z.enum(BUYER_KINDS).nullable().optional(),
  })
  .strict();

export const partyPatchSchema = z
  .object({
    name: z.string().min(1).max(160).optional(),
    roles: z.array(z.enum(PARTY_ROLES)).min(1).optional(),
    supplierSource: z.enum(SUPPLIER_SOURCES).nullable().optional(),
    buyerKind: z.enum(BUYER_KINDS).nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const contactSchema = z
  .object({
    name: z.string().min(1).max(120),
    phone: z.string().max(40).nullable().optional(),
    email: z.string().email().nullable().optional(),
  })
  .strict();

export const addressSchema = z
  .object({
    line: z.string().min(1).max(240),
    city: z.string().max(80).nullable().optional(),
    countryId: z.string().min(1).nullable().optional(),
  })
  .strict();

export const productCreateSchema = z
  .object({
    nameEn: z.string().min(1).max(120),
    nameGu: z.string().min(1).max(120),
  })
  .strict();

export const namedActiveSchema = z
  .object({
    name: z.string().min(1).max(80),
  })
  .strict();

export const gradeCreateSchema = namedActiveSchema.extend({ productId: z.string().min(1) }).strict();
export const varietyCreateSchema = gradeCreateSchema;

export const warehouseCreateSchema = z
  .object({
    name: z.string().min(1).max(120),
    kind: z.enum(WAREHOUSE_KINDS),
  })
  .strict();

export const activePatchSchema = z.object({ active: z.boolean() }).strict();

export const countryCreateSchema = z
  .object({
    nameEn: z.string().min(1).max(80),
    nameGu: z.string().min(1).max(80),
    marketGroup: z.string().min(1).max(40),
  })
  .strict();

export const destinationRuleSchema = z
  .object({
    productId: z.string().min(1),
    countryId: z.string().min(1),
    note: z.string().max(240).nullable().optional(),
  })
  .strict();

const qtyString = z.string().regex(/^(?:0|[1-9]\d*)(\.\d{1,3})?$/);

export const inquiryLineSchema = z
  .object({
    productId: z.string().min(1),
    gradeId: z.string().min(1).nullable().optional(),
    quantity: qtyString,
    unitId: z.string().min(1),
  })
  .strict();

export const inquiryCreateSchema = z
  .object({
    buyerPartyId: z.string().min(1),
    destinationCountryId: z.string().min(1).nullable().optional(),
    note: z.string().min(1).max(1000),
    lines: z.array(inquiryLineSchema).min(1).max(20),
  })
  .strict();

export const comparisonSchema = z
  .object({
    inquiryLineId: z.string().min(1),
    supplierPartyId: z.string().min(1),
    price: moneyString,
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
  })
  .strict();

export const quotationLineSchema = inquiryLineSchema.extend({ price: moneyString }).strict();

export const quotationCreateSchema = z
  .object({
    inquiryId: z.string().min(1),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    marginAmount: moneyString.nullable().optional(),
    note: z.string().min(1).max(1000),
    lines: z.array(quotationLineSchema).min(1).max(20),
    costs: z.array(z.object({ label: z.string().min(1).max(80), amount: moneyString }).strict()).max(20),
  })
  .strict();

export const proformaCreateSchema = z.object({ quotationId: z.string().min(1) }).strict();

export const salesOrderCreateSchema = z
  .object({
    proformaId: z.string().min(1),
    incotermCode: z.enum(INCOTERMS_2020),
    paymentTermId: z.string().min(1),
    customTermNote: z.string().max(300).nullable().optional(),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    confirmationNote: z.string().min(1).max(500),
    supplyPath: z.enum(['STOCK', 'PURCHASE', 'BOTH']),
  })
  .strict();

export const purchaseNeedSchema = z
  .object({
    productId: z.string().min(1),
    gradeId: z.string().min(1).nullable().optional(),
    quantity: qtyString,
    unitId: z.string().min(1),
    salesOrderId: z.string().min(1).nullable().optional(),
    note: z.string().min(1).max(500),
  })
  .strict();

export const supplierQuoteSchema = z
  .object({
    supplierPartyId: z.string().min(1),
    productId: z.string().min(1),
    gradeId: z.string().min(1).nullable().optional(),
    unitId: z.string().min(1),
    price: moneyString,
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    qualityNote: z.string().min(1).max(500),
    paymentTermId: z.string().min(1),
    customTermNote: z.string().max(300).nullable().optional(),
  })
  .strict();

export const purchaseOrderSchema = z
  .object({
    path: z.enum(['BACK_TO_BACK', 'STOCK']),
    salesOrderId: z.string().min(1).nullable().optional(),
    supplierPartyId: z.string().min(1),
    paymentTermId: z.string().min(1),
    customTermNote: z.string().max(300).nullable().optional(),
    productId: z.string().min(1),
    gradeId: z.string().min(1).nullable().optional(),
    quantity: qtyString,
    unitId: z.string().min(1),
    price: moneyString,
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    note: z.string().min(1).max(500),
    extraProductIds: z.array(z.string().min(1)).max(20).optional(),
  })
  .strict();

export const purchaseBillSchema = z.object({ purchaseOrderId: z.string().min(1), note: z.string().min(1).max(500) }).strict();

export const shipmentCreateSchema = z.object({ salesOrderId: z.string().min(1) }).strict();

export const logisticsJobSchema = z
  .object({
    shipmentId: z.string().min(1),
    forwarderPartyId: z.string().min(1).nullable().optional(),
    chaPartyId: z.string().min(1).nullable().optional(),
    shippingLinePartyId: z.string().min(1).nullable().optional(),
    containerNumber: z.string().min(1).max(40).nullable().optional(),
  })
  .strict();

export const logisticsCostSchema = z
  .object({
    kind: z.enum(['FREIGHT', 'INLAND', 'PORT', 'INSURANCE', 'OTHER']),
    otherName: z.string().min(1).max(80).nullable().optional(),
    amount: moneyString,
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
  })
  .strict();

export const trackingSchema = z
  .object({
    note: z.string().min(1).max(500),
    happenedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

export const logisticsPostSchema = z.object({ idempotencyKey: z.string().min(8).max(80) }).strict();

export const POSTING_INTENT_KINDS = [
  'SALE_INVOICE',
  'PURCHASE_BILL',
  'PAYMENT',
  'LOGISTICS_COST',
  'GST',
  'TDS',
  'FX',
  'VALUATION',
  'PROFIT',
  'OPENING',
  'FY',
  'HSN',
] as const;

export const postingIntentSchema = z
  .object({
    kind: z.enum(POSTING_INTENT_KINDS),
    sourceType: z.string().min(1).max(40),
    sourceId: z.string().min(1),
    idempotencyKey: z.string().min(8).max(80),
  })
  .strict();

export const documentRuleSchema = z
  .object({
    name: z.string().min(1).max(120),
    productId: z.string().min(1).nullable().optional(),
    countryId: z.string().min(1).nullable().optional(),
    required: z.boolean(),
  })
  .strict();

export const ruleRenameSchema = z.object({ name: z.string().min(1).max(120) }).strict();

export const checklistAddSchema = z.object({ name: z.string().min(1).max(120), required: z.boolean() }).strict();

export const fileUploadSchema = z
  .object({
    filename: z.string().min(1).max(120),
    contentBase64: z.string().min(1).max(2_000_000),
  })
  .strict();

export const shipmentPatchSchema = z
  .object({
    exporterPartyId: z.string().min(1).nullable(),
    gstChoice: z.enum(['LUT_WITHOUT_IGST', 'IGST_PAYABLE']),
  })
  .strict();

export const inspectionSchema = z
  .object({
    stage: z.enum(['INWARD', 'PRE_EXPORT']),
    result: z.enum(['PASS', 'FAIL']),
    note: z.string().min(1).max(1000),
    lotId: z.string().min(1).nullable().optional(),
    shipmentId: z.string().min(1).nullable().optional(),
  })
  .strict();

export const receiptSchema = z
  .object({
    warehouseId: z.string().min(1),
    productId: z.string().min(1),
    gradeId: z.string().min(1).nullable().optional(),
    unitId: z.string().min(1),
    quantity: qtyString,
    lotCode: z.string().min(1).max(40).optional(),
    purchaseOrderId: z.string().min(1).nullable().optional(),
    note: z.string().min(1).max(300),
  })
  .strict();

export const stockMoveSchema = z
  .object({
    lotId: z.string().min(1),
    warehouseId: z.string().min(1),
    quantity: qtyString,
    note: z.string().min(1).max(300),
  })
  .strict();

export const reservationSchema = stockMoveSchema
  .extend({ salesOrderId: z.string().min(1).nullable().optional() })
  .strict();

export const transferSchema = z
  .object({
    lotId: z.string().min(1),
    fromWarehouseId: z.string().min(1),
    toWarehouseId: z.string().min(1),
    quantity: qtyString,
    note: z.string().min(1).max(300),
  })
  .strict();

export const purchaseExpenseSchema = z
  .object({
    purchaseBillId: z.string().min(1).nullable().optional(),
    label: z.string().min(1).max(80),
    amount: moneyString,
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    note: z.string().min(1).max(500),
  })
  .strict();

export const conversationSchema = z.object({ partyId: z.string().min(1), note: z.string().min(1).max(1000) }).strict();
export const followUpSchema = z
  .object({
    partyId: z.string().min(1),
    dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: z.string().min(1).max(500),
  })
  .strict();

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export function can(permissions: readonly string[], code: string): boolean {
  return permissions.includes(code);
}

export function formatAmount(value: string): string {
  const trimmed = value.trim();
  const negative = trimmed.startsWith('-');
  const raw = negative ? trimmed.slice(1) : trimmed;
  const [whole, frac = ''] = raw.split('.');
  const padded = (frac + '00').slice(0, 2);
  return `${negative ? '-' : ''}${whole}.${padded}`;
}

export function assertMesigoDatabase(databaseUrl: string): string {
  let name = '';
  try {
    name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, '').split('?')[0] ?? '');
  } catch {
    throw new Error('DATABASE_URL is not a valid URL');
  }
  if (!/^mesigo(_[a-z0-9]+)?$/.test(name)) {
    throw new Error('Refusing to open a database that is not dedicated to MESIGO');
  }
  return name;
}
