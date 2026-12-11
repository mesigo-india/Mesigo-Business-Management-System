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

export function PurchasePage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const orders = useQuery({ queryKey: ['purchase-orders'], queryFn: () => api<{ items: Array<{ id: string; number: string; path: string; supplierName: string; productName: string; paymentTermCode: string; posted: boolean; taxCategory: null }> }>('/api/v1/purchase-orders') });
  const parties = useQuery({ queryKey: ['parties'], queryFn: () => api<{ items: Array<{ id: string; name: string }> }>('/api/v1/parties') });
  const products = useQuery({ queryKey: ['products'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/products') });
  const units = useQuery({ queryKey: ['units'], queryFn: () => api<{ items: Array<{ id: string; name: string }> }>('/api/v1/units') });
  const terms = useQuery({ queryKey: ['terms'], queryFn: () => api<{ items: Array<{ id: string; audience: string; nameEn: string }> }>('/api/v1/payment-terms') });
  const [path, setPath] = useState<'STOCK' | 'BACK_TO_BACK'>('STOCK');
  const [supplierPartyId, setSupplier] = useState('');
  const [productId, setProduct] = useState('');
  const [unitId, setUnit] = useState('');
  const [paymentTermId, setTerm] = useState('');
  const [price, setPrice] = useState('1.00');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const supplierTerms = terms.data?.items.filter((item) => item.audience === 'SUPPLIER') ?? [];
  const create = useMutation({
    mutationFn: () =>
      api('/api/v1/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          path,
          supplierPartyId: supplierPartyId || parties.data?.items[0]?.id,
          paymentTermId: paymentTermId || supplierTerms[0]?.id,
          productId: productId || products.data?.items[0]?.id,
          quantity: '1',
          unitId: unitId || units.data?.items[0]?.id,
          price,
          currencyCode: 'INR',
          note,
        }),
      }),
    onSuccess: () => {
      setNote('');
      void client.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (orders.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.po')}>
      <p className="text-sm text-muted">{language === 'gu' ? 'એક ઓર્ડર, એક માલ. બિલ draft રહે છે અને ખાતામાં જતું નથી.' : 'One order, one product. A bill stays a draft and does not enter the ledger.'}</p>
      {can('purchase.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('nav.po')}>
              <SelectInput value={path} onChange={(event) => setPath(event.target.value as 'STOCK' | 'BACK_TO_BACK')}>
                <option value="STOCK">Stock</option>
                <option value="BACK_TO_BACK">Back-to-back</option>
              </SelectInput>
            </Field>
            <Field label={t('nav.parties')}>
              <SelectInput value={supplierPartyId} onChange={(event) => setSupplier(event.target.value)}>
                {parties.data?.items.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.products')}>
              <SelectInput value={productId} onChange={(event) => setProduct(event.target.value)}>
                {products.data?.items.map((product) => <option key={product.id} value={product.id}>{product.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.units')}>
              <SelectInput value={unitId} onChange={(event) => setUnit(event.target.value)}>
                {units.data?.items.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.terms')}>
              <SelectInput value={paymentTermId} onChange={(event) => setTerm(event.target.value)}>
                {supplierTerms.map((term) => <option key={term.id} value={term.id}>{term.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('field.amount')}><TextInput value={price} onChange={(event) => setPrice(event.target.value)} /></Field>
            <Field label={t('field.memo')}><TextInput value={note} onChange={(event) => setNote(event.target.value)} required /></Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!orders.data?.items.length ? <EmptyState text={t('nav.po')} /> : (
        <DataTable headers={[t('field.memo'), t('nav.parties'), t('nav.terms'), t('status.posted')]}>
          {orders.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">{row.number} · {row.productName}</td>
              <td className="px-3 py-3">{row.supplierName}</td>
              <td className="px-3 py-3">{row.paymentTermCode}</td>
              <td className="px-3 py-3"><Badge tone={row.posted ? 'posted' : 'draft'}>{row.posted ? t('status.posted') : t('status.draft')}</Badge></td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
