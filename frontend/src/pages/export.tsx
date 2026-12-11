import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Badge, Button, Card, DataTable, EmptyState, Field, Page, SelectInput, Skeleton } from '../ui';

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

type ShipmentRow = {
  id: string;
  number: string;
  incotermCode: string | null;
  exporter: { kind: string; name?: string };
  gstChoice: string | null;
  gstRate: null;
  gstAmount: null;
};

export function ShipmentsPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ['shipments'], queryFn: () => api<{ items: ShipmentRow[] }>('/api/v1/shipments') });
  const parties = useQuery({ queryKey: ['parties'], queryFn: () => api<{ items: Array<{ id: string; name: string }> }>('/api/v1/parties') });
  const [id, setId] = useState('');
  const [gstChoice, setChoice] = useState<'LUT_WITHOUT_IGST' | 'IGST_PAYABLE'>('LUT_WITHOUT_IGST');
  const [exporterPartyId, setExporter] = useState('');
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: () =>
      api(`/api/v1/shipments/${id || rows.data?.items[0]?.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ exporterPartyId: exporterPartyId || null, gstChoice }),
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['shipments'] }),
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.shipments')}>
      <p className="text-sm text-muted">{language === 'gu' ? 'GSTની પસંદગી નામ છે. દર અને રકમ ગણાતી નથી.' : 'The GST choice is a name. No rate and no amount are calculated.'}</p>
      {can('export.write') && rows.data?.items.length ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
            <Field label={t('nav.shipments')}>
              <SelectInput value={id} onChange={(event) => setId(event.target.value)}>
                {rows.data.items.map((row) => <option key={row.id} value={row.id}>{row.number}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.export')}>
              <SelectInput value={gstChoice} onChange={(event) => setChoice(event.target.value as 'LUT_WITHOUT_IGST' | 'IGST_PAYABLE')}>
                <option value="LUT_WITHOUT_IGST">LUT without IGST</option>
                <option value="IGST_PAYABLE">IGST payable</option>
              </SelectInput>
            </Field>
            <Field label={t('nav.parties')}>
              <SelectInput value={exporterPartyId} onChange={(event) => setExporter(event.target.value)}>
                <option value="">MESIGO</option>
                {parties.data?.items.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
              </SelectInput>
            </Field>
            <Button type="submit">{t('action.save')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!rows.data?.items.length ? <EmptyState text={t('nav.shipments')} /> : (
        <DataTable headers={[t('nav.shipments'), 'Incoterm', 'GST']}>
          {rows.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">{row.number} · {row.exporter.name ?? row.exporter.kind}</td>
              <td className="px-3 py-3">{row.incotermCode}</td>
              <td className="px-3 py-3"><Badge tone="pending">{row.gstChoice ?? '—'}</Badge></td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
