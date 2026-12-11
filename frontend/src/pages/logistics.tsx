import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Badge, DataTable, EmptyState, Page, Skeleton } from '../ui';

export function LogisticsPage() {
  const { t, language } = useI18n();
  const rows = useQuery({
    queryKey: ['logistics'],
    queryFn: () =>
      api<{ items: Array<{ id: string; shipmentNumber: string; containerNumber: string | null; costs: Array<{ kind: string; otherName: string | null; amount: string; currencyCode: string }>; tracking: Array<{ note: string }>; posted: boolean }> }>('/api/v1/logistics'),
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.logistics')}>
      <p className="text-sm text-muted">{language === 'gu' ? 'ખર્ચ અહીં નોંધાય છે. હિસાબમાં બીજી બાકી બનતી નથી. ટ્રેકિંગ દસ્તાવેજ ચેકલિસ્ટથી અલગ છે.' : 'Costs are recorded here. They do not create a second ledger balance. Tracking is separate from the document checklist.'}</p>
      {!rows.data?.items.length ? <EmptyState text={t('nav.logistics')} /> : (
        <DataTable headers={[t('nav.shipments'), t('nav.logistics'), t('status.posted')]}>
          {rows.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">{row.shipmentNumber} · {row.containerNumber ?? '—'}</td>
              <td className="px-3 py-3">{row.costs.map((cost) => `${cost.kind}${cost.otherName ? ` ${cost.otherName}` : ''} ${cost.amount} ${cost.currencyCode}`).join(', ') || '—'} · {row.tracking.map((note) => note.note).join(', ')}</td>
              <td className="px-3 py-3"><Badge tone="draft">{row.posted ? t('status.posted') : t('status.draft')}</Badge></td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
