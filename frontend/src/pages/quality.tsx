import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Badge, Button, Card, DataTable, EmptyState, Field, Page, SelectInput, Skeleton, TextInput } from '../ui';

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

export function InspectionsPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rows = useQuery({
    queryKey: ['inspections'],
    queryFn: () => api<{ items: Array<{ id: string; stage: string; result: string; note: string; coaRequired: boolean }> }>('/api/v1/inspections'),
  });
  const stock = useQuery({ queryKey: ['stock'], queryFn: () => api<{ items: Array<{ lotId: string; lotCode: string }> }>('/api/v1/stock') });
  const shipments = useQuery({ queryKey: ['shipments'], queryFn: () => api<{ items: Array<{ id: string; number: string }> }>('/api/v1/shipments') });
  const [stage, setStage] = useState<'INWARD' | 'PRE_EXPORT'>('INWARD');
  const [result, setResult] = useState<'PASS' | 'FAIL'>('PASS');
  const [lotId, setLot] = useState('');
  const [shipmentId, setShipment] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () =>
      api('/api/v1/inspections', {
        method: 'POST',
        body: JSON.stringify({
          stage,
          result,
          note,
          lotId: stage === 'INWARD' ? lotId || stock.data?.items[0]?.lotId : null,
          shipmentId: stage === 'PRE_EXPORT' ? shipmentId || shipments.data?.items[0]?.id : null,
        }),
      }),
    onSuccess: () => {
      setNote('');
      void client.invalidateQueries({ queryKey: ['inspections'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.inspections')}>
      <p className="text-sm text-muted">{language === 'gu' ? 'આવકની તપાસ અને નિકાસ પહેલાંની તપાસ અલગ ઘટના છે. પ્રમાણપત્ર જરૂરી નથી.' : 'Inward and pre-export inspections are separate events. A certificate is not required.'}</p>
      {can('quality.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('nav.inspections')}>
              <SelectInput value={stage} onChange={(event) => setStage(event.target.value as 'INWARD' | 'PRE_EXPORT')}>
                <option value="INWARD">Inward</option>
                <option value="PRE_EXPORT">Pre-export</option>
              </SelectInput>
            </Field>
            <Field label={t('status.posted')}>
              <SelectInput value={result} onChange={(event) => setResult(event.target.value as 'PASS' | 'FAIL')}>
                <option value="PASS">Pass</option>
                <option value="FAIL">Fail</option>
              </SelectInput>
            </Field>
            {stage === 'INWARD' ? (
              <Field label={t('nav.stock')}>
                <SelectInput value={lotId} onChange={(event) => setLot(event.target.value)}>
                  {stock.data?.items.map((row) => <option key={row.lotId} value={row.lotId}>{row.lotCode}</option>)}
                </SelectInput>
              </Field>
            ) : (
              <Field label="Shipment">
                <SelectInput value={shipmentId} onChange={(event) => setShipment(event.target.value)}>
                  {shipments.data?.items.map((row) => <option key={row.id} value={row.id}>{row.number}</option>)}
                </SelectInput>
              </Field>
            )}
            <Field label={t('field.memo')}><TextInput value={note} onChange={(event) => setNote(event.target.value)} required /></Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!rows.data?.items.length ? <EmptyState text={t('nav.inspections')} /> : (
        <DataTable headers={[t('nav.inspections'), t('status.posted'), t('field.memo')]}>
          {rows.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">{row.stage}</td>
              <td className="px-3 py-3"><Badge tone={row.result === 'PASS' ? 'posted' : 'danger'}>{row.result}</Badge></td>
              <td className="px-3 py-3">{row.note}{row.coaRequired ? '' : ''}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
