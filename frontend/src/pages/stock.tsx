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

type StockRow = {
  lotId: string;
  lotCode: string;
  warehouseName: string;
  warehouseKind: string;
  productName: string;
  quantity: string;
};

export function StockPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const stock = useQuery({ queryKey: ['stock'], queryFn: () => api<{ valuation: string; items: StockRow[] }>('/api/v1/stock') });
  const products = useQuery({ queryKey: ['products'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/products') });
  const units = useQuery({ queryKey: ['units'], queryFn: () => api<{ items: Array<{ id: string; name: string }> }>('/api/v1/units') });
  const warehouses = useQuery({ queryKey: ['warehouses'], queryFn: () => api<{ items: Array<{ id: string; name: string; kind: string }> }>('/api/v1/warehouses') });
  const [warehouseId, setWarehouse] = useState('');
  const [productId, setProduct] = useState('');
  const [unitId, setUnit] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const receive = useMutation({
    mutationFn: () =>
      api('/api/v1/stock/receipts', {
        method: 'POST',
        body: JSON.stringify({
          warehouseId: warehouseId || warehouses.data?.items[0]?.id,
          productId: productId || products.data?.items[0]?.id,
          unitId: unitId || units.data?.items[0]?.id,
          quantity,
          note,
        }),
      }),
    onSuccess: () => {
      setNote('');
      void client.invalidateQueries({ queryKey: ['stock'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (stock.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.stock')}>
      <Badge tone="pending">{stock.data?.valuation}</Badge>
      <p className="text-sm text-muted">{language === 'gu' ? 'અહીં ફક્ત જથ્થો છે. રૂપિયાનો સ્તંભ નથી.' : 'This screen is quantity only. There is no rupee column.'}</p>
      {can('inventory.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); receive.mutate(); }}>
            <Field label={t('nav.warehouses')}>
              <SelectInput value={warehouseId} onChange={(event) => setWarehouse(event.target.value)}>
                {warehouses.data?.items.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.products')}>
              <SelectInput value={productId} onChange={(event) => setProduct(event.target.value)}>
                {products.data?.items.map((row) => <option key={row.id} value={row.id}>{row.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.units')}>
              <SelectInput value={unitId} onChange={(event) => setUnit(event.target.value)}>
                {units.data?.items.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.stock')}><TextInput value={quantity} onChange={(event) => setQuantity(event.target.value)} /></Field>
            <Field label={t('field.memo')}><TextInput value={note} onChange={(event) => setNote(event.target.value)} required /></Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!stock.data?.items.length ? <EmptyState text={t('nav.stock')} /> : (
        <DataTable headers={[t('nav.products'), t('nav.warehouses'), t('nav.stock')]}>
          {stock.data.items.map((row) => (
            <tr key={`${row.lotId}-${row.warehouseName}`}>
              <td className="px-3 py-3">{row.productName} · {row.lotCode}</td>
              <td className="px-3 py-3">{row.warehouseName} · {row.warehouseKind}</td>
              <td className="px-3 py-3 tabular-nums">{row.quantity}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
