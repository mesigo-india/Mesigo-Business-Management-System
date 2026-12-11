import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Badge, Card, DataTable, EmptyState, Page, Skeleton } from '../ui';

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function ReportsPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const profit = useQuery({ queryKey: ['report-pl'], queryFn: () => api<{ profit: string; income: string; expense: string }>('/api/v1/reports/profit-loss') });
  const sheet = useQuery({ queryKey: ['report-bs'], queryFn: () => api<{ profit: string; asset: string; liability: string; equity: string }>('/api/v1/reports/balance-sheet') });
  const cash = useQuery({ queryKey: ['report-cf'], queryFn: () => api<{ profit: string; cash: string; bank: string }>('/api/v1/reports/cash-flow') });
  const stock = useQuery({
    queryKey: ['report-stock'],
    enabled: can('inventory.read'),
    queryFn: () => api<{ valuation: string; items: Array<{ productName: string; quantity: string; warehouseName: string }> }>('/api/v1/reports/stock'),
  });
  if (profit.isLoading || sheet.isLoading || cash.isLoading || stock.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.reports')}>
      <Badge tone="pending">{profit.data?.profit}</Badge>
      <p className="text-sm text-muted">{language === 'gu' ? 'આ આંકડા પોસ્ટ થયેલ રોજમેળમાંથી છે. નફાનું સૂત્ર બાકી છે. સ્ટોક પર રૂપિયા નથી.' : 'These figures come from posted journals. The profit formula is pending. Stock has no rupees.'}</p>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <h2 className="mb-2 font-medium">{language === 'gu' ? 'નફો-નુકસાન' : 'Profit and loss'}</h2>
          <Figure label={language === 'gu' ? 'આવક' : 'Income'} value={profit.data?.income ?? ''} />
          <Figure label={language === 'gu' ? 'ખર્ચ' : 'Expense'} value={profit.data?.expense ?? ''} />
        </Card>
        <Card>
          <h2 className="mb-2 font-medium">{language === 'gu' ? 'પાકું સરવૈયું' : 'Balance sheet'}</h2>
          <Figure label={language === 'gu' ? 'મિલકત' : 'Assets'} value={sheet.data?.asset ?? ''} />
          <Figure label={language === 'gu' ? 'જવાબદારી' : 'Liabilities'} value={sheet.data?.liability ?? ''} />
          <Figure label={language === 'gu' ? 'મૂડી' : 'Equity'} value={sheet.data?.equity ?? ''} />
        </Card>
        <Card>
          <h2 className="mb-2 font-medium">{language === 'gu' ? 'રોકડ પ્રવાહ' : 'Cash flow'}</h2>
          <Figure label={language === 'gu' ? 'રોકડ' : 'Cash'} value={cash.data?.cash ?? ''} />
          <Figure label={language === 'gu' ? 'બેંક' : 'Bank'} value={cash.data?.bank ?? ''} />
        </Card>
      </div>
      {!can('inventory.read') ? null : !stock.data?.items.length ? <EmptyState text={t('nav.stock')} /> : (
        <DataTable headers={[t('nav.products'), t('nav.warehouses'), t('nav.stock')]}>
          {stock.data.items.map((row) => (
            <tr key={`${row.productName}-${row.warehouseName}`}>
              <td className="px-3 py-3">{row.productName}</td>
              <td className="px-3 py-3">{row.warehouseName}</td>
              <td className="px-3 py-3 tabular-nums">{row.quantity}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
