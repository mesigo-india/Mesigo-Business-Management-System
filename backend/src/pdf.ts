import { existsSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { Document, Font, Page, Text, renderToBuffer } from '@react-pdf/renderer';

const fontDir = existsSync(join(process.cwd(), 'assets/fonts'))
  ? join(process.cwd(), 'assets/fonts')
  : join(process.cwd(), 'backend/assets/fonts');

Font.register({ family: 'Noto Sans', src: join(fontDir, 'NotoSans-Regular.ttf') });
Font.register({ family: 'Noto Sans Gujarati', src: join(fontDir, 'NotoSansGujarati-Regular.ttf') });

export type ProfileCompany = {
  legalName: string;
  city: string;
  state: string;
  country: string;
};

export function companyProfileLines(company: ProfileCompany): string[] {
  return [
    company.legalName,
    `${company.city}, ${company.state}, ${company.country}`,
    'Customer document, English',
    'Registration numbers are not printed on this document.',
  ];
}

function page(children: React.ReactNode) {
  return React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: 'A4', style: { padding: 48, fontSize: 12, fontFamily: 'Noto Sans' } },
      children,
      React.createElement(Text, { style: { marginTop: 24, fontFamily: 'Noto Sans Gujarati', fontSize: 11 } }, 'મેસિગો'),
    ),
  );
}

export async function renderCompanyProfile(company: ProfileCompany): Promise<Buffer> {
  const lines = companyProfileLines(company);
  const doc = page(
    lines.map((line, index) =>
      React.createElement(Text, { key: String(index), style: { marginBottom: 12, fontSize: index === 0 ? 18 : 12 } }, line),
    ),
  );
  return renderToBuffer(doc);
}

export async function renderChecklistPreview(input: { legalName: string; shipmentNumber: string; lines: string[] }): Promise<Buffer> {
  const body = [
    input.legalName,
    `Shipment ${input.shipmentNumber}`,
    'Customer document, English',
    'Registration numbers are not printed on this document.',
    ...input.lines.map((line) => `Document: ${line}`),
  ];
  const doc = page(body.map((line, index) => React.createElement(Text, { key: String(index), style: { marginBottom: 10 } }, line)));
  return renderToBuffer(doc);
}
