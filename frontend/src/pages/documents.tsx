import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Button, Card, DataTable, EmptyState, Field, Page, SelectInput, Skeleton, TextInput } from '../ui';

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

export function DocumentsPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rules = useQuery({ queryKey: ['document-rules'], queryFn: () => api<{ items: Array<{ id: string; name: string; required: boolean }> }>('/api/v1/document-rules') });
  const products = useQuery({ queryKey: ['products'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/products') });
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/countries') });
  const [name, setName] = useState('');
  const [productId, setProduct] = useState('');
  const [countryId, setCountry] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () =>
      api('/api/v1/document-rules', {
        method: 'POST',
        body: JSON.stringify({ name, productId: productId || null, countryId: countryId || null, required: true }),
      }),
    onSuccess: () => {
      setName('');
      void client.invalidateQueries({ queryKey: ['document-rules'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rules.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.documents')}>
      <p className="text-sm text-muted">{language === 'gu' ? 'શિપમેન્ટ બને ત્યારે ચેકલિસ્ટ જામે છે. પછી નિયમ બદલાય તો જૂની યાદી ન બદલાય.' : 'A checklist freezes when the shipment is created. A later rule edit does not change it.'}</p>
      {can('documents.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('field.memo')}><TextInput value={name} onChange={(event) => setName(event.target.value)} required /></Field>
            <Field label={t('nav.products')}>
              <SelectInput value={productId} onChange={(event) => setProduct(event.target.value)}>
                <option value="" />
                {products.data?.items.map((row) => <option key={row.id} value={row.id}>{row.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.countries')}>
              <SelectInput value={countryId} onChange={(event) => setCountry(event.target.value)}>
                <option value="" />
                {countries.data?.items.map((row) => <option key={row.id} value={row.id}>{row.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!rules.data?.items.length ? <EmptyState text={t('nav.documents')} /> : (
        <DataTable headers={[t('field.memo')]}>
          {rules.data.items.map((row) => (
            <tr key={row.id}><td className="px-3 py-3">{row.name}</td></tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
