import { PrismaClient, type RegistrationKind } from '@prisma/client';
import { PERMISSIONS, POSTING_POLICY_KEYS, REGISTRATION_KINDS, ROLE_GRANTS, ROLE_CODES } from '@mesigo/shared';
import { hashPassword } from './crypto';

const ROLE_NAMES = {
  admin: ['સંચાલન', 'Administration'],
  trade: ['વેપાર', 'Trade'],
  accounts: ['હિસાબ', 'Accounts'],
} as const;

const POLICIES: Record<(typeof POSTING_POLICY_KEYS)[number], [string, string]> = {
  GST: ['નિકાસ GSTના નામ સચવાય. દર મંજૂર નથી, તેથી કરની રકમ પોસ્ટ થતી નથી.', 'Export GST names can be stored. Rates are not approved, so a tax amount is not posted.'],
  TDS: ['TDS ક્યાં લાગે તે મંજૂર નથી. TDSની રકમ પોસ્ટ થતી નથી.', 'Where TDS applies is not approved. A TDS amount is not posted.'],
  FX: ['માણસે લખેલ દર સચવાય. તફાવત ગણાતો નથી અને પોસ્ટ થતો નથી.', 'A human-entered rate can be stored. A difference is not calculated or posted.'],
  VALUATION: ['સ્ટોકની નાણાં કિંમત મંજૂર નથી.', 'Stock valuation is not approved.'],
  PROFIT: ['વાસ્તવિક નફાનું સૂત્ર મંજૂર નથી.', 'The actual profit formula is not approved.'],
  OPENING: ['શરૂઆતી બાકી મંજૂર નથી.', 'Opening balances are not approved.'],
  FY: ['નાણાકીય વર્ષ મંજૂર નથી.', 'The financial year is not approved.'],
  HSN: ['HSN કોડ મંજૂર નથી.', 'HSN codes are not approved.'],
  SALE_INVOICE: ['વેચાણ ઇન્વોઇસની પોસ્ટ મંજૂર નથી.', 'Sales invoice posting is not approved.'],
  PURCHASE_BILL: ['ખરીદ બિલની પોસ્ટ મંજૂર નથી.', 'Purchase bill posting is not approved.'],
  PAYMENT: ['ચુકવણીની પોસ્ટ મંજૂર નથી.', 'Payment posting is not approved.'],
  LOGISTICS_COST: ['લોજિસ્ટિક્સ ખર્ચની પોસ્ટ મંજૂર નથી.', 'Logistics cost posting is not approved.'],
  ACCOUNT_CODE: ['ખાતા કોડ મંજૂર નથી. ખાતાં જૂથથી રહે છે.', 'Account codes are not approved. Accounts stay in groups.'],
};

export function devPasswords() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed dummy users in production');
  }
  return {
    admin: 'Mesigo-Dev-Admin-1',
    trade: 'Mesigo-Dev-Trade-1',
    accounts: 'Mesigo-Dev-Accounts-1',
  };
}

export const DEV_USERS = {
  admin: 'admin@mesigo.test',
  trade: 'trade@mesigo.test',
  accounts: 'accounts@mesigo.test',
} as const;

export async function seed(prisma: PrismaClient) {
  const existing = await prisma.company.findFirst();
  if (existing) return existing;
  const passwords = devPasswords();
  await prisma.permission.createMany({ data: PERMISSIONS.map((code) => ({ code })) });
  const permissionRows = await prisma.permission.findMany();
  const permissionId = new Map(permissionRows.map((row) => [row.code, row.id]));
  const roleId = new Map<string, string>();
  for (const code of ROLE_CODES) {
    const [nameGu, nameEn] = ROLE_NAMES[code];
    const role = await prisma.role.create({ data: { code, nameGu, nameEn } });
    roleId.set(code, role.id);
    await prisma.rolePermission.createMany({
      data: ROLE_GRANTS[code].map((permission) => ({
        roleId: role.id,
        permissionId: permissionId.get(permission) as string,
      })),
    });
  }
  const company = await prisma.company.create({
    data: {
      legalName: 'MESIGO INDIA PRIVATE LIMITED',
      city: 'Ahmedabad',
      state: 'Gujarat',
      country: 'India',
    },
  });
  await prisma.registration.createMany({
    data: REGISTRATION_KINDS.map((kind) => ({ companyId: company.id, kind: kind as RegistrationKind, valueEnc: null })),
  });
  const people = [
    ['admin', 'સંચાલક', DEV_USERS.admin, passwords.admin],
    ['trade', 'વેપાર', DEV_USERS.trade, passwords.trade],
    ['accounts', 'હિસાબ', DEV_USERS.accounts, passwords.accounts],
  ] as const;
  for (const [role, name, email, password] of people) {
    await prisma.user.create({
      data: {
        companyId: company.id,
        name,
        email,
        passwordHash: await hashPassword(password),
        language: 'gu',
        theme: 'light',
        roles: { create: { roleId: roleId.get(role) as string } },
      },
    });
  }
  await prisma.currency.createMany({
    data: [
      { code: 'INR', nameGu: 'ભારતીય રૂપિયો', nameEn: 'Indian rupee' },
      { code: 'USD', nameGu: 'અમેરિકી ડોલર', nameEn: 'US dollar' },
      { code: 'EUR', nameGu: 'યુરો', nameEn: 'Euro' },
      { code: 'AED', nameGu: 'યુએઈ દિરહામ', nameEn: 'UAE dirham' },
    ],
  });
  await prisma.numberSequence.createMany({
    data: [
      ['inquiry', 'INQ-'],
      ['quotation', 'QT-'],
      ['proforma', 'PI-'],
      ['sales_order', 'SO-'],
      ['purchase_order', 'PO-'],
      ['goods_receipt', 'GR-'],
      ['shipment', 'SH-'],
      ['journal', 'JR-'],
      ['purchase_bill', 'PB-'],
    ].map(([documentType, prefix]) => ({ documentType, prefix, nextNumber: 1, padding: 4 })),
  });
  await prisma.account.createMany({
    data: [
      ['ASSET', 'રોકડ', 'Cash', 'cash'],
      ['ASSET', 'બેંક', 'Bank', 'bank'],
      ['ASSET', 'લેણું', 'Receivable', 'receivable'],
      ['LIABILITY', 'દેણું', 'Payable', 'payable'],
      ['EQUITY', 'મૂડી', 'Capital', 'capital'],
      ['INCOME', 'વેચાણ', 'Sales', 'sales'],
      ['EXPENSE', 'ખરીદ', 'Purchase', 'purchase'],
      ['EXPENSE', 'ખર્ચ', 'Expense', 'expense'],
    ].map(([group, nameGu, nameEn, reportTag]) => ({
      companyId: company.id,
      group: group as 'ASSET',
      nameGu,
      nameEn,
      reportTag,
      code: null,
    })),
  });
  await prisma.fiscalPeriod.create({
    data: { companyId: company.id, label: 'UNASSIGNED', fyApproved: false, closed: false },
  });
  await prisma.postingPolicy.createMany({
    data: POSTING_POLICY_KEYS.map((key) => ({
      key,
      approved: false,
      noteGu: POLICIES[key][0],
      noteEn: POLICIES[key][1],
    })),
  });
  return company;
}
