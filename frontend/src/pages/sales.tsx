import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Badge, Button, Card, DataTable, EmptyState, ErrorNote, Field, Page, SelectInput, Skeleton, TextArea, TextInput } from '../ui';

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

export function InquiriesPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const inquiries = useQuery({ queryKey: ['inquiries'], queryFn: () => api<{ items: Array<{ id: string; number: string; buyerName: string; destination: string | null }> }>('/api/v1/inquiries') });
  const buyers = useQuery({ queryKey: ['buyers'], queryFn: () => api<{ items: Array<{ id: string; name: string }> }>('/api/v1/buyers') });
  const products = useQuery({ queryKey: ['products'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/products') });
  const units = useQuery({ queryKey: ['units'], queryFn: () => api<{ items: Array<{ id: string; name: string }> }>('/api/v1/units') });
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/countries') });
  const [buyerPartyId, setBuyerPartyId] = useState('');
  const [productId, setProductId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [destinationCountryId, setDestinationCountryId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () =>
      api('/api/v1/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          buyerPartyId: buyerPartyId || buyers.data?.items[0]?.id,
          destinationCountryId: destinationCountryId || null,
          note,
          lines: [{ productId: productId || products.data?.items[0]?.id, quantity, unitId: unitId || units.data?.items[0]?.id }],
        }),
      }),
    onSuccess: () => {
      setNote('');
      void client.invalidateQueries({ queryKey: ['inquiries'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (inquiries.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.inquiries')}>
      <p className="text-sm text-muted">{t('sales.noSkip')}</p>
      {can('sales.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('nav.parties')}>
              <SelectInput value={buyerPartyId} onChange={(event) => setBuyerPartyId(event.target.value)}>
                <option value="" />
                {buyers.data?.items.map((buyer) => <option key={buyer.id} value={buyer.id}>{buyer.name}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.countries')}>
              <SelectInput value={destinationCountryId} onChange={(event) => setDestinationCountryId(event.target.value)}>
                <option value="" />
                {countries.data?.items.map((country) => <option key={country.id} value={country.id}>{country.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.products')}>
              <SelectInput value={productId} onChange={(event) => setProductId(event.target.value)}>
                {products.data?.items.map((product) => <option key={product.id} value={product.id}>{product.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.units')}>
              <SelectInput value={unitId} onChange={(event) => setUnitId(event.target.value)}>
                {units.data?.items.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('field.amount')}><TextInput value={quantity} onChange={(event) => setQuantity(event.target.value)} /></Field>
            <Field label={t('field.memo')}><TextArea value={note} onChange={(event) => setNote(event.target.value)} required /></Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!inquiries.data?.items.length ? <EmptyState text={t('nav.inquiries')} /> : (
        <DataTable headers={[t('field.memo'), t('nav.parties'), t('nav.countries')]}>
          {inquiries.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3"><Link to={`/inquiries/${row.id}`}>{row.number}</Link></td>
              <td className="px-3 py-3">{row.buyerName}</td>
              <td className="px-3 py-3">{row.destination ?? '—'}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}

export function InquiryDetailPage() {
  const { id = '' } = useParams();
  const { t, language } = useI18n();
  const { can } = useAuth();
  const inquiry = useQuery({ queryKey: ['inquiry', id], queryFn: () => api<{ id: string; number: string; note: string; lines: Array<{ id: string; productId: string; unitId: string; quantity: string; product: { nameEn: string } }> }>(`/api/v1/inquiries/${id}`) });
  const rules = useQuery({ queryKey: ['inquiry-rules', id], queryFn: () => api<{ evaluated: boolean; items: unknown[] }>(`/api/v1/inquiries/${id}/rules`) });
  const [quoteId, setQuoteId] = useState('');
  const [margin, setMargin] = useState('0.00');
  const [error, setError] = useState('');
  const quote = useMutation({
    mutationFn: () => {
      const line = inquiry.data?.lines[0];
      return api<{ id: string; marginAmount: string | null; profit: string }>('/api/v1/quotations', {
        method: 'POST',
        body: JSON.stringify({
          inquiryId: id,
          currencyCode: 'USD',
          marginAmount: can('margin.read') ? margin : null,
          note: inquiry.data?.note ?? 'Offer',
          lines: line ? [{ productId: line.productId, quantity: line.quantity, unitId: line.unitId, price: '1.00' }] : [],
          costs: [],
        }),
      });
    },
    onSuccess: (created) => setQuoteId(`${created.id} · ${created.profit}`),
    onError: (reason) => setError(failText(reason, language)),
  });
  if (inquiry.isLoading) return <Skeleton />;
  if (inquiry.isError || !inquiry.data) return <ErrorNote text={failText(inquiry.error, language)} />;
  return (
    <Page title={inquiry.data.number}>
      <p>{inquiry.data.note}</p>
      <Badge tone="pending">{rules.data?.evaluated ? t('nav.rules') : t('sales.noSkip')}</Badge>
      <p className="text-sm text-muted">{t('sales.profitPending')}</p>
      {inquiry.data.lines.map((line) => <p key={line.id}>{line.product.nameEn} · {line.quantity}</p>)}
      {can('sales.write') ? (
        <Card>
          {can('margin.read') ? <Field label={t('roles.marginNote')}><TextInput value={margin} onChange={(event) => setMargin(event.target.value)} /></Field> : <p className="text-sm">{t('sales.marginHidden')}</p>}
          <Button className="mt-3" onClick={() => quote.mutate()}>{t('action.create')}</Button>
          {quoteId ? <p className="mt-3">{quoteId}</p> : null}
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
    </Page>
  );
}

export function OrdersPage() {
  const { t } = useI18n();
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => api<{ items: Array<{ id: string; number: string; supplyPath: string; incotermCode: string; currencyCode: string; ledgerPosted: boolean }> }>('/api/v1/sales-orders') });
  if (orders.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.orders')}>
      <p className="text-sm text-muted">{t('sales.noSkip')}</p>
      {!orders.data?.items.length ? <EmptyState text={t('nav.orders')} /> : (
        <DataTable headers={[t('field.memo'), 'Incoterm', t('field.currency'), t('status.posted')]}>
          {orders.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">{row.number} · {row.supplyPath}</td>
              <td className="px-3 py-3">{row.incotermCode}</td>
              <td className="px-3 py-3">{row.currencyCode}</td>
              <td className="px-3 py-3">{row.ledgerPosted ? t('status.posted') : t('status.draft')}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}

export function FollowUpsPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ['followups'], queryFn: () => api<{ items: Array<{ id: string; partyName: string; dueOn: string; note: string }> }>('/api/v1/follow-ups') });
  const parties = useQuery({ queryKey: ['parties'], queryFn: () => api<{ items: Array<{ id: string; name: string }> }>('/api/v1/parties') });
  const [partyId, setPartyId] = useState('');
  const [dueOn, setDueOn] = useState('2026-12-20');
  const [note, setNote] = useState('');
  const [talk, setTalk] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/follow-ups', { method: 'POST', body: JSON.stringify({ partyId: partyId || parties.data?.items[0]?.id, dueOn, note }) }),
    onSuccess: () => { setNote(''); void client.invalidateQueries({ queryKey: ['followups'] }); },
    onError: (reason) => setError(failText(reason, language)),
  });
  const conversation = useMutation({
    mutationFn: () => api('/api/v1/conversations', { method: 'POST', body: JSON.stringify({ partyId: partyId || parties.data?.items[0]?.id, note: talk }) }),
    onSuccess: () => setTalk(''),
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.followups')}>
      <Card>
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
          <Field label={t('nav.parties')}>
            <SelectInput value={partyId} onChange={(event) => setPartyId(event.target.value)}>
              {parties.data?.items.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
            </SelectInput>
          </Field>
          <Field label={t('field.date')}><TextInput type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></Field>
          <Field label={t('field.memo')}><TextInput value={note} onChange={(event) => setNote(event.target.value)} required /></Field>
          <Button type="submit">{t('action.create')}</Button>
        </form>
        <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); conversation.mutate(); }}>
          <TextInput value={talk} onChange={(event) => setTalk(event.target.value)} placeholder={t('field.memo')} />
          <Button type="submit">{t('action.save')}</Button>
        </form>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
      <DataTable headers={[t('nav.parties'), t('field.date'), t('field.memo')]}>
        {rows.data?.items.map((row) => (
          <tr key={row.id}><td className="px-3 py-3">{row.partyName}</td><td className="px-3 py-3">{row.dueOn}</td><td className="px-3 py-3">{row.note}</td></tr>
        ))}
      </DataTable>
    </Page>
  );
}
