import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Badge, Button, Card, DataTable, EmptyState, ErrorNote, Field, Page, SelectInput, Skeleton, TextInput } from '../ui';

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

const ROLES = ['BUYER', 'SUPPLIER', 'FORWARDER', 'CHA', 'SHIPPING_LINE'] as const;
const SOURCES = ['FARMER', 'PRODUCER', 'PROCESSOR', 'WHOLESALER', 'OTHER'] as const;
const BUYERS = ['IMPORTER', 'DISTRIBUTOR', 'WHOLESALER', 'SUPERMARKET', 'LARGE_BUYER'] as const;
const KINDS = ['OWN', 'THIRD_PARTY', 'PORT'] as const;

type Party = {
  id: string;
  name: string;
  active: boolean;
  roles: string[];
  supplierSource: string | null;
  buyerKind: string | null;
  taxCategory: null;
  contacts: Array<{ id: string; name: string; phone: string | null; email: string | null }>;
  addresses: Array<{ id: string; line: string; city: string | null }>;
};

export function PartiesPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const parties = useQuery({ queryKey: ['parties'], queryFn: () => api<{ items: Party[] }>('/api/v1/parties') });
  const [name, setName] = useState('');
  const [roles, setRoles] = useState<string[]>(['BUYER']);
  const [supplierSource, setSupplierSource] = useState('');
  const [buyerKind, setBuyerKind] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () =>
      api('/api/v1/parties', {
        method: 'POST',
        body: JSON.stringify({
          name,
          roles,
          supplierSource: roles.includes('SUPPLIER') && supplierSource ? supplierSource : null,
          buyerKind: roles.includes('BUYER') && buyerKind ? buyerKind : null,
        }),
      }),
    onSuccess: () => {
      setName('');
      setError('');
      void client.invalidateQueries({ queryKey: ['parties'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (parties.isLoading) return <Skeleton />;
  if (parties.isError) return <ErrorNote text={failText(parties.error, language)} />;
  return (
    <Page title={t('nav.parties')}>
      <p className="text-sm text-muted">{t('masters.taxNote')}</p>
      {can('master.write') ? (
        <Card>
          <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('field.name')}><TextInput value={name} onChange={(event) => setName(event.target.value)} required /></Field>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  className={`rounded-control border px-3 py-1 text-sm ${roles.includes(role) ? 'border-accent' : 'border-line'}`}
                  onClick={() => setRoles((current) => (current.includes(role) ? current.filter((item) => item !== role) : [...current, role]))}
                >
                  {role}
                </button>
              ))}
            </div>
            {roles.includes('SUPPLIER') ? (
              <Field label={t('field.source')}>
                <SelectInput value={supplierSource} onChange={(event) => setSupplierSource(event.target.value)}>
                  <option value="" />
                  {SOURCES.map((source) => <option key={source}>{source}</option>)}
                </SelectInput>
              </Field>
            ) : null}
            {roles.includes('BUYER') ? (
              <Field label={t('field.kind')}>
                <SelectInput value={buyerKind} onChange={(event) => setBuyerKind(event.target.value)}>
                  <option value="" />
                  {BUYERS.map((kind) => <option key={kind}>{kind}</option>)}
                </SelectInput>
              </Field>
            ) : null}
            <Button type="submit">{t('action.create')}</Button>
            {error ? <p className="text-sm text-danger">{error}</p> : null}
          </form>
        </Card>
      ) : null}
      {!parties.data?.items.length ? <EmptyState text={t('nav.parties')} /> : (
        <DataTable headers={[t('field.name'), t('field.role'), t('field.source'), t('status.open')]}>
          {parties.data.items.map((party) => (
            <tr key={party.id}>
              <td className="px-3 py-3"><Link to={`/parties/${party.id}`}>{party.name}</Link></td>
              <td className="px-3 py-3">{party.roles.join(', ')}</td>
              <td className="px-3 py-3">{party.supplierSource ?? '—'}</td>
              <td className="px-3 py-3">{party.active ? t('common.yes') : t('common.no')}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}

export function PartyDetailPage() {
  const { id = '' } = useParams();
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const party = useQuery({ queryKey: ['party', id], queryFn: () => api<Party>(`/api/v1/parties/${id}`) });
  const [contact, setContact] = useState('');
  const [line, setLine] = useState('');
  const [error, setError] = useState('');
  const refresh = () => void client.invalidateQueries({ queryKey: ['party', id] });
  const addContact = useMutation({
    mutationFn: () => api(`/api/v1/parties/${id}/contacts`, { method: 'POST', body: JSON.stringify({ name: contact }) }),
    onSuccess: () => { setContact(''); refresh(); },
    onError: (reason) => setError(failText(reason, language)),
  });
  const addAddress = useMutation({
    mutationFn: () => api(`/api/v1/parties/${id}/addresses`, { method: 'POST', body: JSON.stringify({ line }) }),
    onSuccess: () => { setLine(''); refresh(); },
    onError: (reason) => setError(failText(reason, language)),
  });
  const deactivate = useMutation({
    mutationFn: () => api(`/api/v1/parties/${id}`, { method: 'PATCH', body: JSON.stringify({ active: false }) }),
    onSuccess: refresh,
  });
  if (party.isLoading) return <Skeleton />;
  if (party.isError || !party.data) return <ErrorNote text={failText(party.error, language)} />;
  const row = party.data;
  return (
    <Page title={row.name}>
      <div className="flex flex-wrap gap-2">
        {row.roles.map((role) => <Badge key={role} tone="draft">{role}</Badge>)}
        <Badge tone="pending">{t('masters.taxNote')}</Badge>
      </div>
      {can('master.write') && row.active ? <Button variant="quiet" onClick={() => deactivate.mutate()}>{t('action.deactivate')}</Button> : null}
      <Card>
        <h2 className="mb-3 font-medium">{t('nav.parties')}</h2>
        <form className="mb-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); addContact.mutate(); }}>
          <TextInput value={contact} onChange={(event) => setContact(event.target.value)} placeholder={t('field.name')} />
          <Button type="submit">{t('action.create')}</Button>
        </form>
        {row.contacts.map((item) => <p key={item.id}>{item.name}</p>)}
        <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); addAddress.mutate(); }}>
          <TextInput value={line} onChange={(event) => setLine(event.target.value)} placeholder={t('field.address')} />
          <Button type="submit">{t('action.create')}</Button>
        </form>
        {row.addresses.map((item) => <p key={item.id}>{item.line}</p>)}
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
    </Page>
  );
}

export function ProductsPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const products = useQuery({ queryKey: ['products'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string; nameGu: string; hsn: null; active: boolean }>; hsnPolicy: string }>('/api/v1/products') });
  const [nameEn, setNameEn] = useState('');
  const [nameGu, setNameGu] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/products', { method: 'POST', body: JSON.stringify({ nameEn, nameGu }) }),
    onSuccess: () => { setNameEn(''); setNameGu(''); void client.invalidateQueries({ queryKey: ['products'] }); },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (products.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.products')}>
      <p className="text-sm text-muted">{t('masters.hsn')}</p>
      {can('master.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('field.nameGu')}><TextInput value={nameGu} onChange={(event) => setNameGu(event.target.value)} required /></Field>
            <Field label={t('field.nameEn')}><TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} required /></Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      <DataTable headers={[t('field.nameGu'), t('field.nameEn'), 'HSN']}>
        {products.data?.items.map((product) => (
          <tr key={product.id}>
            <td className="px-3 py-3">{product.nameGu}</td>
            <td className="px-3 py-3">{product.nameEn}</td>
            <td className="px-3 py-3">{product.hsn ?? t('status.policyPending')}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

function NamedList({ path, title, withProduct = false }: { path: string; title: string; withProduct?: boolean }) {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: [path], queryFn: () => api<{ items: Array<{ id: string; name: string; productNameEn?: string; active: boolean }> }>(`/api/v1/${path}`) });
  const products = useQuery({ queryKey: ['products'], enabled: withProduct, queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/products') });
  const [name, setName] = useState('');
  const [productId, setProductId] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api(`/api/v1/${path}`, { method: 'POST', body: JSON.stringify(withProduct ? { name, productId: productId || products.data?.items[0]?.id } : { name }) }),
    onSuccess: () => { setName(''); void client.invalidateQueries({ queryKey: [path] }); },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={title}>
      {can('master.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            {withProduct ? (
              <Field label={t('nav.products')}>
                <SelectInput value={productId || products.data?.items[0]?.id || ''} onChange={(event) => setProductId(event.target.value)}>
                  {products.data?.items.map((product) => <option key={product.id} value={product.id}>{product.nameEn}</option>)}
                </SelectInput>
              </Field>
            ) : null}
            <Field label={t('field.name')}><TextInput value={name} onChange={(event) => setName(event.target.value)} required /></Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!rows.data?.items.length ? <EmptyState text={title} /> : (
        <DataTable headers={[t('field.name'), t('nav.products'), t('status.open')]}>
          {rows.data.items.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">{row.name}</td>
              <td className="px-3 py-3">{row.productNameEn ?? '—'}</td>
              <td className="px-3 py-3">{row.active ? t('common.yes') : t('common.no')}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}

export function GradesPage() {
  const { t } = useI18n();
  return <NamedList path="grades" title={t('nav.grades')} withProduct />;
}
export function VarietiesPage() {
  const { t } = useI18n();
  return <NamedList path="varieties" title={t('nav.varieties')} withProduct />;
}
export function UnitsPage() {
  const { t } = useI18n();
  return <NamedList path="units" title={t('nav.units')} />;
}
export function PacksPage() {
  const { t } = useI18n();
  return <NamedList path="packs" title={t('nav.packs')} />;
}

export function WarehousesPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ['warehouses'], queryFn: () => api<{ items: Array<{ id: string; name: string; kind: string; active: boolean }>; namesPolicy: string }>('/api/v1/warehouses') });
  const [name, setName] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('OWN');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/warehouses', { method: 'POST', body: JSON.stringify({ name, kind }) }),
    onSuccess: () => { setName(''); void client.invalidateQueries({ queryKey: ['warehouses'] }); },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.warehouses')}>
      <p className="text-sm text-muted">{t('status.policyPending')}</p>
      {can('master.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('field.name')}><TextInput value={name} onChange={(event) => setName(event.target.value)} required /></Field>
            <Field label={t('field.kind')}>
              <SelectInput value={kind} onChange={(event) => setKind(event.target.value as (typeof KINDS)[number])}>
                {KINDS.map((item) => <option key={item}>{item}</option>)}
              </SelectInput>
            </Field>
            <div className="self-end"><Button type="submit">{t('action.create')}</Button></div>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      <DataTable headers={[t('field.name'), t('field.kind')]}>
        {rows.data?.items.map((row) => (
          <tr key={row.id}><td className="px-3 py-3">{row.name}</td><td className="px-3 py-3">{row.kind}</td></tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function TermsPage() {
  const { t, language } = useI18n();
  const terms = useQuery({ queryKey: ['terms'], queryFn: () => api<{ percentages: string; items: Array<{ id: string; audience: string; code: string; nameEn: string; nameGu: string }> }>('/api/v1/payment-terms') });
  if (terms.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.terms')}>
      <p className="text-sm text-muted">{t('masters.percent')}</p>
      <DataTable headers={[t('field.kind'), t('field.name')]}>
        {terms.data?.items.map((term) => (
          <tr key={term.id}>
            <td className="px-3 py-3">{term.audience}</td>
            <td className="px-3 py-3">{language === 'gu' ? `${term.nameGu} · ${term.nameEn}` : term.nameEn}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function IncotermsPage() {
  const { t } = useI18n();
  const rows = useQuery({ queryKey: ['incoterms'], queryFn: () => api<{ defaultCode: null; items: Array<{ code: string; nameEn: string }> }>('/api/v1/incoterms') });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.incoterms')}>
      <p className="text-sm text-muted">{t('masters.noDefault')}</p>
      <DataTable headers={['Incoterm', t('field.name')]}>
        {rows.data?.items.map((row) => (
          <tr key={row.code}><td className="px-3 py-3">{row.code}</td><td className="px-3 py-3">{row.nameEn}</td></tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function CountriesPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ['countries'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string; nameGu: string; marketGroup: string }> }>('/api/v1/countries') });
  const [nameEn, setNameEn] = useState('');
  const [nameGu, setNameGu] = useState('');
  const [marketGroup, setMarketGroup] = useState('OTHER');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/countries', { method: 'POST', body: JSON.stringify({ nameEn, nameGu, marketGroup }) }),
    onSuccess: () => { setNameEn(''); setNameGu(''); void client.invalidateQueries({ queryKey: ['countries'] }); },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rows.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.countries')}>
      {can('master.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('field.nameGu')}><TextInput value={nameGu} onChange={(event) => setNameGu(event.target.value)} required /></Field>
            <Field label={t('field.nameEn')}><TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} required /></Field>
            <Field label={t('field.kind')}><TextInput value={marketGroup} onChange={(event) => setMarketGroup(event.target.value)} required /></Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      <DataTable headers={[t('field.nameGu'), t('field.nameEn'), t('field.kind')]}>
        {rows.data?.items.map((row) => (
          <tr key={row.id}><td className="px-3 py-3">{row.nameGu}</td><td className="px-3 py-3">{row.nameEn}</td><td className="px-3 py-3">{row.marketGroup}</td></tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function RulesPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const rules = useQuery({ queryKey: ['rules'], queryFn: () => api<{ items: Array<{ id: string; productNameEn: string; countryNameEn: string; documents: string[] }> }>('/api/v1/destination-rules') });
  const products = useQuery({ queryKey: ['products'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/products') });
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => api<{ items: Array<{ id: string; nameEn: string }> }>('/api/v1/countries') });
  const [productId, setProductId] = useState('');
  const [countryId, setCountryId] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/destination-rules', { method: 'POST', body: JSON.stringify({ productId: productId || products.data?.items[0]?.id, countryId: countryId || countries.data?.items[0]?.id }) }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['rules'] }),
    onError: (reason) => setError(failText(reason, language)),
  });
  if (rules.isLoading) return <Skeleton />;
  return (
    <Page title={t('nav.rules')}>
      <p className="text-sm text-muted">{t('masters.emptyRules')}</p>
      {can('master.write') ? (
        <Card>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <Field label={t('nav.products')}>
              <SelectInput value={productId || products.data?.items[0]?.id || ''} onChange={(event) => setProductId(event.target.value)}>
                {products.data?.items.map((item) => <option key={item.id} value={item.id}>{item.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Field label={t('nav.countries')}>
              <SelectInput value={countryId || countries.data?.items[0]?.id || ''} onChange={(event) => setCountryId(event.target.value)}>
                {countries.data?.items.map((item) => <option key={item.id} value={item.id}>{item.nameEn}</option>)}
              </SelectInput>
            </Field>
            <Button type="submit">{t('action.create')}</Button>
          </form>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </Card>
      ) : null}
      {!rules.data?.items.length ? <EmptyState text={t('masters.emptyRules')} /> : (
        <DataTable headers={[t('nav.products'), t('nav.countries')]}>
          {rules.data.items.map((rule) => (
            <tr key={rule.id}><td className="px-3 py-3">{rule.productNameEn}</td><td className="px-3 py-3">{rule.countryNameEn}</td></tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}
