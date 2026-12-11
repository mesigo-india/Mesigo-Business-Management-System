import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { currencyCreateSchema, loginSchema, userCreateSchema } from '@mesigo/shared';
import { api, ApiError, type SessionUser } from '../api';
import { useAuth } from '../auth';
import { formatWhen } from '../format';
import { useI18n } from '../i18n';
import { Badge, Button, Card, DataTable, EmptyState, ErrorNote, Field, Modal, Page, SelectInput, Skeleton, TextInput } from '../ui';

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

export function LoginPage() {
  const { t, language, setLanguage } = useI18n();
  const { setUser } = useAuth();
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const [error, setError] = useState('');
  const login = useMutation({
    mutationFn: (values: { email: string; password: string }) =>
      api<SessionUser>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(values) }),
    onSuccess: (user) => setUser(user),
    onError: (reason) => setError(failText(reason, language)),
  });

  return (
    <main className="grid min-h-screen place-items-center bg-paper px-4">
      <Card>
        <div className="mb-6 flex items-center justify-between gap-6">
          <h1 className="text-xl font-semibold">{t('login.title')}</h1>
          <div className="text-sm">
            <button className={language === 'gu' ? 'font-semibold' : 'text-muted'} onClick={() => setLanguage('gu')}>ગુજરાતી</button>
            <span className="px-2 text-muted">|</span>
            <button className={language === 'en' ? 'font-semibold' : 'text-muted'} onClick={() => setLanguage('en')}>English</button>
          </div>
        </div>
        <form className="grid w-[min(24rem,80vw)] gap-4" onSubmit={form.handleSubmit((values) => login.mutate(values))}>
          <Field label={t('field.email')} error={form.formState.errors.email ? t('field.email') : undefined}>
            <TextInput type="email" autoComplete="username" {...form.register('email')} />
          </Field>
          <Field label={t('field.password')} error={form.formState.errors.password ? t('field.password') : undefined}>
            <TextInput type="password" autoComplete="current-password" {...form.register('password')} />
          </Field>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button type="submit" disabled={login.isPending}>{t('login.submit')}</Button>
        </form>
      </Card>
    </main>
  );
}

export function DashboardPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const journals = useQuery({
    queryKey: ['journals', 1],
    enabled: can('journal.read'),
    queryFn: () => api<{ items: Array<{ id: string; number: string | null; memo: string; status: string; createdAt: string }> }>('/api/v1/journals?page=1&pageSize=25'),
  });
  const registrations = useQuery({
    queryKey: ['registrations'],
    enabled: can('registration.read'),
    queryFn: () => api<{ items: Array<{ kind: string; present: boolean }> }>('/api/v1/registrations'),
  });
  const margin = useQuery({
    queryKey: ['margin'],
    enabled: can('margin.read'),
    queryFn: () => api<{ status: string; amount: null }>('/api/v1/commercial/margin'),
  });
  const drafts = journals.data?.items.filter((item) => item.status === 'DRAFT') ?? [];

  return (
    <Page title={t('dashboard.title')}>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <p className="text-sm text-muted">{t('dashboard.drafts')}</p>
          <p className="num mt-2 text-xl">{can('journal.read') ? drafts.length : '—'}</p>
        </Card>
        <Card>
          <p className="text-sm text-muted">{t('dashboard.noProfit')}</p>
          <Badge tone="pending">{t('status.policyPending')}</Badge>
        </Card>
        {can('margin.read') ? (
          <Card>
            <p className="text-sm text-muted">{t('roles.marginNote')}</p>
            <p className="mt-2">{margin.data?.amount === null ? t('status.policyPending') : null}</p>
          </Card>
        ) : null}
      </div>
      {can('registration.read') && registrations.data ? (
        <Card>
          <h2 className="mb-3 font-medium">{t('dashboard.registrations')}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {registrations.data.items.map((item) => (
              <li key={item.kind} className="flex justify-between border-b border-line py-2 text-sm">
                <span>{item.kind}</span>
                <span>{item.present ? t('status.present') : t('status.missing')}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {journals.data ? (
        <DataTable headers={[t('field.memo'), t('field.kind'), t('field.date')]}>
          {journals.data.items.map((item) => (
            <tr key={item.id} className="hover:bg-paper">
              <td className="px-3 py-3"><Link to={`/journals/${item.id}`}>{item.memo}</Link></td>
              <td className="px-3 py-3"><Badge tone={item.status === 'POSTED' ? 'posted' : 'draft'}>{item.status === 'POSTED' ? t('status.posted') : t('status.draft')}</Badge></td>
              <td className="px-3 py-3">{formatWhen(item.createdAt, language)}</td>
            </tr>
          ))}
        </DataTable>
      ) : null}
    </Page>
  );
}

export function CompanyPage() {
  const { t } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const company = useQuery({ queryKey: ['company'], queryFn: () => api<{ legalName: string; city: string; state: string; country: string; addressLine: string | null; letterhead: string }>('/api/v1/company') });
  const form = useForm({ values: company.data ? { legalName: company.data.legalName, city: company.data.city, state: company.data.state, country: company.data.country, addressLine: company.data.addressLine ?? '' } : undefined });
  const save = useMutation({
    mutationFn: (values: { legalName: string; city: string; state: string; country: string; addressLine: string }) =>
      api('/api/v1/company', { method: 'PATCH', body: JSON.stringify({ ...values, addressLine: values.addressLine || null }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['company'] }),
  });
  if (company.isLoading) return <Skeleton />;
  if (company.isError) return <ErrorNote text={failText(company.error, 'gu')} onRetry={() => company.refetch()} />;
  return (
    <Page title={t('company.title')} action={<a className="text-sm underline" href="/api/v1/company/profile.pdf">{t('action.downloadPdf')}</a>}>
      <Card>
        <p className="mb-4 text-sm text-muted">{t('company.addressNote')}</p>
        <p className="mb-4 text-sm text-muted">{t('company.pdfNote')}</p>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
          <Field label={t('field.name')}><TextInput disabled={!can('company.write')} {...form.register('legalName')} /></Field>
          <Field label={t('field.city')}><TextInput disabled={!can('company.write')} {...form.register('city')} /></Field>
          <Field label={t('field.state')}><TextInput disabled={!can('company.write')} {...form.register('state')} /></Field>
          <Field label={t('field.country')}><TextInput disabled={!can('company.write')} {...form.register('country')} /></Field>
          <Field label={t('field.address')}><TextInput disabled={!can('company.write')} {...form.register('addressLine')} /></Field>
          {can('company.write') ? <div className="md:col-span-2"><Button type="submit">{t('action.save')}</Button></div> : null}
        </form>
        <p className="mt-4 text-sm"><Badge tone="pending">{t('status.policyPending')}</Badge> <span className="text-muted">{company.data?.letterhead}</span></p>
      </Card>
    </Page>
  );
}

export function RegistrationsPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['registrations'], queryFn: () => api<{ items: Array<{ kind: string; present: boolean; masked: string | null }> }>('/api/v1/registrations') });
  const [kind, setKind] = useState('PAN');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: () => api(`/api/v1/registrations/${kind}`, { method: 'PUT', body: JSON.stringify({ value: value.trim() ? value : null }) }),
    onSuccess: () => {
      setValue('');
      setError('');
      void client.invalidateQueries({ queryKey: ['registrations'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (list.isLoading) return <Skeleton />;
  return (
    <Page title={t('registrations.title')}>
      <p className="text-sm text-muted">{t('registrations.maskNote')}</p>
      <Card>
        <form className="grid gap-4 md:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <Field label={t('field.kind')}>
            <SelectInput value={kind} onChange={(event) => setKind(event.target.value)}>
              {list.data?.items.map((item) => <option key={item.kind}>{item.kind}</option>)}
            </SelectInput>
          </Field>
          <Field label={t('field.value')}><TextInput type="password" value={value} onChange={(event) => setValue(event.target.value)} autoComplete="off" /></Field>
          <div className="self-end"><Button type="submit">{t('action.save')}</Button></div>
        </form>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
      <DataTable headers={[t('field.kind'), t('field.value')]}>
        {list.data?.items.map((item) => (
          <tr key={item.kind}>
            <td className="px-3 py-3">{item.kind}</td>
            <td className="px-3 py-3">{item.present ? `${t('status.present')} ${item.masked ?? ''}` : t('status.missing')}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function UsersPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<{ items: Array<{ id: string; name: string; email: string; active: boolean; roles: Array<{ code: string }> }> }>('/api/v1/users') });
  const form = useForm({ resolver: zodResolver(userCreateSchema), defaultValues: { name: '', email: '', password: '', roleCode: 'trade' as const } });
  const [error, setError] = useState('');
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [nextPassword, setNextPassword] = useState('');
  const reset = useMutation({
    mutationFn: () => api(`/api/v1/users/${resetFor}/password`, { method: 'POST', body: JSON.stringify({ password: nextPassword }) }),
    onSuccess: () => {
      setResetFor(null);
      setNextPassword('');
      setError('');
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  const create = useMutation({
    mutationFn: (values: { name: string; email: string; password: string; roleCode: 'admin' | 'trade' | 'accounts' }) =>
      api('/api/v1/users', { method: 'POST', body: JSON.stringify(values) }),
    onSuccess: () => {
      form.reset();
      setError('');
      void client.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (users.isLoading) return <Skeleton />;
  return (
    <Page title={t('users.title')}>
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <Field label={t('field.name')}><TextInput {...form.register('name')} /></Field>
          <Field label={t('field.email')}><TextInput type="email" {...form.register('email')} /></Field>
          <Field label={t('field.password')}><TextInput type="password" {...form.register('password')} /></Field>
          <Field label={t('field.role')}>
            <SelectInput {...form.register('roleCode')}>
              <option value="admin">admin</option>
              <option value="trade">trade</option>
              <option value="accounts">accounts</option>
            </SelectInput>
          </Field>
          <Button type="submit">{t('action.create')}</Button>
        </form>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
      <DataTable headers={[t('field.name'), t('field.email'), t('field.role'), t('status.open')]}>
        {users.data?.items.map((user) => (
          <tr key={user.id}>
            <td className="px-3 py-3">{user.name}</td>
            <td className="px-3 py-3">{user.email}</td>
            <td className="px-3 py-3">{user.roles.map((role) => role.code).join(', ')}</td>
            <td className="px-3 py-3">
              {user.active ? t('common.yes') : t('common.no')}
              <Button type="button" variant="quiet" className="ml-3" onClick={() => { setResetFor(user.id); setNextPassword(''); }}>{t('users.reset')}</Button>
            </td>
          </tr>
        ))}
      </DataTable>
      <Modal open={!!resetFor} title={t('users.reset')} onOpenChange={(open) => { if (!open) setResetFor(null); }}>
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); reset.mutate(); }}>
          <Field label={t('field.newPassword')}><TextInput type="password" value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} /></Field>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button type="submit">{t('action.save')}</Button>
        </form>
      </Modal>
    </Page>
  );
}

export function RolesPage() {
  const { t, language } = useI18n();
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<{ items: Array<{ code: string; nameGu: string; nameEn: string; permissions: string[] }> }>('/api/v1/roles') });
  if (roles.isLoading) return <Skeleton />;
  return (
    <Page title={t('roles.title')}>
      <p className="text-sm text-muted">{t('roles.marginNote')}</p>
      <div className="grid gap-4">
        {roles.data?.items.map((role) => (
          <Card key={role.code}>
            <h2 className="font-medium">{language === 'gu' ? role.nameGu : role.nameEn} · {role.code}</h2>
            <p className="mt-2 text-sm text-muted">{role.permissions.join(', ')}</p>
          </Card>
        ))}
      </div>
    </Page>
  );
}

export function CurrenciesPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['currencies'], queryFn: () => api<{ items: Array<{ code: string; nameGu: string; nameEn: string; active: boolean }>; rateFormula: string }>('/api/v1/currencies') });
  const form = useForm({ resolver: zodResolver(currencyCreateSchema), defaultValues: { code: '', nameGu: '', nameEn: '', minorUnits: 2 } });
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: (values: { code: string; nameGu: string; nameEn: string; minorUnits: number }) =>
      api('/api/v1/currencies', { method: 'POST', body: JSON.stringify({ ...values, code: values.code.toUpperCase() }) }),
    onSuccess: () => {
      form.reset({ code: '', nameGu: '', nameEn: '', minorUnits: 2 });
      setError('');
      void client.invalidateQueries({ queryKey: ['currencies'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (list.isLoading) return <Skeleton />;
  return (
    <Page title={t('currencies.title')}>
      <p className="text-sm text-muted">{t('currencies.noFormula')}</p>
      <Card>
        <form className="grid gap-4 md:grid-cols-3" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <Field label={t('field.currency')}><TextInput maxLength={3} {...form.register('code')} /></Field>
          <Field label={t('field.nameGu')}><TextInput {...form.register('nameGu')} /></Field>
          <Field label={t('field.nameEn')}><TextInput {...form.register('nameEn')} /></Field>
          <Button type="submit">{t('action.create')}</Button>
        </form>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
      <DataTable headers={[t('field.currency'), t('field.nameGu'), t('field.nameEn'), t('status.open')]}>
        {list.data?.items.map((item) => (
          <tr key={item.code}>
            <td className="px-3 py-3">{item.code}</td>
            <td className="px-3 py-3">{item.nameGu}</td>
            <td className="px-3 py-3">{item.nameEn}</td>
            <td className="px-3 py-3">{item.active ? t('common.yes') : t('common.no')}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function SequencesPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['sequences'], queryFn: () => api<{ items: Array<{ documentType: string; prefix: string; nextNumber: number; padding: number }>; legalNumbering: string }>('/api/v1/sequences') });
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: (item: { documentType: string; prefix: string }) =>
      api(`/api/v1/sequences/${item.documentType}`, { method: 'PATCH', body: JSON.stringify({ prefix: item.prefix }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['sequences'] }),
    onError: (reason) => setError(failText(reason, language)),
  });
  if (list.isLoading) return <Skeleton />;
  return (
    <Page title={t('sequences.title')}>
      <p className="text-sm text-muted">{t('sequences.policyNote')}</p>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <DataTable headers={[t('field.kind'), t('field.prefix'), t('field.value')]}>
        {list.data?.items.map((item) => (
          <tr key={item.documentType}>
            <td className="px-3 py-3">{item.documentType}</td>
            <td className="px-3 py-3">
              <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); save.mutate({ documentType: item.documentType, prefix: String(data.get('prefix') ?? '') }); }}>
                <TextInput name="prefix" defaultValue={item.prefix} className="max-w-32" />
                <Button type="submit" variant="quiet">{t('action.save')}</Button>
              </form>
            </td>
            <td className="num px-3 py-3">{item.nextNumber}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function AuditPage() {
  const { t, language } = useI18n();
  const [page, setPage] = useState(1);
  const audit = useQuery({
    queryKey: ['audit', page],
    queryFn: () => api<{ items: Array<{ id: string; action: string; summary: string; createdAt: string; actor: { name: string } | null }>; total: number; pageSize: number }>(`/api/v1/audit?page=${page}&pageSize=25`),
  });
  if (audit.isLoading) return <Skeleton />;
  if (!audit.data?.items.length) return <Page title={t('audit.title')}><EmptyState text={t('audit.empty')} /></Page>;
  return (
    <Page title={t('audit.title')}>
      <DataTable headers={[t('field.date'), t('field.name'), t('field.memo')]}>
        {audit.data.items.map((item) => (
          <tr key={item.id}>
            <td className="px-3 py-3">{formatWhen(item.createdAt, language)}</td>
            <td className="px-3 py-3">{item.actor?.name ?? '—'}</td>
            <td className="px-3 py-3">{item.summary}</td>
          </tr>
        ))}
      </DataTable>
      <div className="flex items-center gap-3">
        <Button variant="quiet" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{t('table.previous')}</Button>
        <span className="num">{page}</span>
        <Button variant="quiet" disabled={page * audit.data.pageSize >= audit.data.total} onClick={() => setPage((value) => value + 1)}>{t('table.next')}</Button>
      </div>
    </Page>
  );
}

export function PreferencesPage() {
  const { t, language, theme } = useI18n();
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const change = useMutation({
    mutationFn: () => api('/api/v1/auth/password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setMessage(t('action.save'));
    },
    onError: (reason) => setMessage(failText(reason, language)),
  });
  return (
    <Page title={t('preferences.title')}>
      <Card>
        <p>{t('field.language')}: {language === 'gu' ? 'ગુજરાતી' : 'English'}</p>
        <p className="mt-2">{t('field.theme')}: {theme === 'light' ? t('field.theme.light') : t('field.theme.dark')}</p>
        <p className="mt-2 text-sm text-muted">{user?.email}</p>
      </Card>
      <Card>
        <form className="grid max-w-md gap-4" onSubmit={(event) => { event.preventDefault(); change.mutate(); }}>
          <Field label={t('field.currentPassword')}><TextInput type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></Field>
          <Field label={t('field.newPassword')}><TextInput type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></Field>
          <Button type="submit">{t('action.save')}</Button>
          {message ? <p className="text-sm">{message}</p> : null}
        </form>
      </Card>
    </Page>
  );
}
