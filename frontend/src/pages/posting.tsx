import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { POSTING_INTENT_KINDS } from '@mesigo/shared';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Badge, Button, Card, DataTable, EmptyState, Field, Page, SelectInput, Skeleton } from '../ui';

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

export function PostingPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rows = useQuery({
    queryKey: ['posting-intents'],
    queryFn: () => api<{ items: Array<{ id: string; kind: string; status: string; journalId: null }> }>('/api/v1/posting-intents'),
  });
  const [kind, setKind] = useState<(typeof POSTING_INTENT_KINDS)[number]>('SALE_INVOICE');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () =>
      api('/api/v1/posting-intents', {
        method: 'POST',
        body: JSON.stringify({ kind, sourceType: 'screen', sourceId: kind, idempotencyKey: `screen-${kind}` }),
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['posting-intents'] }),
    onError: (reason) => {
      setError(failText(reason, language));
      void client.invalidateQueries({ queryKey: ['posting-intents'] });
    },
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.posting')}>
      <p className="text-sm text-muted">{language === 'gu' ? 'આ નકશો બંધ છે. નીતિ મંજૂર થાય ત્યાં સુધી રોજમેળ બનતો નથી.' : 'This map is disabled. No journal is created until a policy is approved.'}</p>
      {can('journal.post') ? (
        <Card>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('nav.posting')}>
              <SelectInput value={kind} onChange={(event) => setKind(event.target.value as (typeof POSTING_INTENT_KINDS)[number])}>
                {POSTING_INTENT_KINDS.map((item) => <option key={item} value={item}>{item}</option>)}
              </SelectInput>
            </Field>
            <Button type="submit">{t('action.post')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!rows.data?.items.length ? <EmptyState text={t('nav.posting')} /> : (
        <DataTable headers={[t('nav.posting'), t('status.posted')]}>
          {rows.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">{row.kind}</td>
              <td className="px-3 py-3"><Badge tone="pending">{row.status}</Badge></td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
