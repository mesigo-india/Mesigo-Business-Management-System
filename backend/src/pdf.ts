import React from 'react';
import { Document, Page, Text, renderToBuffer } from '@react-pdf/renderer';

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

export async function renderCompanyProfile(company: ProfileCompany): Promise<Buffer> {
  const lines = companyProfileLines(company);
  const doc = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: 'A4', style: { padding: 48, fontSize: 12, fontFamily: 'Times-Roman' } },
      lines.map((line, index) =>
        React.createElement(
          Text,
          { key: String(index), style: { marginBottom: 12, fontSize: index === 0 ? 18 : 12 } },
          line,
        ),
      ),
    ),
  );
  return renderToBuffer(doc);
}
