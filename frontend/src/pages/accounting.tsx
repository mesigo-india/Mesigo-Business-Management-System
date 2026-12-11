import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { formatAmount, formatWhen } from '../format';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n/messages';
import { Badge, Button, Card, DataTable, EmptyState, ErrorNote, Field, Modal, Page, SelectInput, Skeleton, TextArea, TextInput } from '../ui';

type Account = { id: string; group: string; nameGu: string; nameEn: string; code: string | null; reportTag: string | null };
type Line = { accountId: string; debit: string; credit: string; currencyCode: string };
type Journal = {
  id: string;
  number: string | null;
  kind: string;
  status: string;
  memo: string;
  taxChoice: string | null;
  taxRate: null;
  createdAt: string;
  postedAt: string | null;
  period: { label: string; closed: boolean; fyApproved: boolean };
  reversalOf: { id: string; number: string | null } | null;
  reversedBy: { id: string; number: string | null } | null;
  lines: Array<Line & { id: string; accountNameGu: string; accountNameEn: string; fxRate: string | null }>;
};

function failText(error: unknown, language: 'gu' | 'en') {
  if (error instanceof ApiError) return language === 'gu' ? error.info.messageGu : error.info.messageEn;
  return language === 'gu' ? 'આ કામ અટક્યું.' : 'This action stopped.';
}

const GROUPS = ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'] as const;
const KINDS = ['MANUAL', 'SALE', 'PURCHASE', 'PAYMENT', 'LOGISTICS', 'TAX', 'FX_DIFFERENCE', 'VALUATION', 'PROFIT', 'OPENING', 'HSN'] as const;

export function AccountsPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: () => api<{ items: Account[]; accountCodes: string }>('/api/v1/accounts') });
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('EXPENSE');
  const [nameGu, setNameGu] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/accounts', { method: 'POST', body: JSON.stringify({ group, nameGu, nameEn }) }),
    onSuccess: () => {
      setNameGu('');
      setNameEn('');
      setError('');
      void client.invalidateQueries({ queryKey: ['accounts'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (accounts.isLoading) return <Skeleton />;
  return (
    <Page title={t('accounts.title')}>
      <p className="text-sm text-muted">{t('accounts.codeNote')}</p>
      <Card>
        <form className="grid gap-4 md:grid-cols-4" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
          <Field label={t('field.group')}>
            <SelectInput value={group} onChange={(event) => setGroup(event.target.value as (typeof GROUPS)[number])}>
              {GROUPS.map((item) => <option key={item} value={item}>{t(`group.${item}` as MessageKey)}</option>)}
            </SelectInput>
          </Field>
          <Field label={t('field.nameGu')}><TextInput value={nameGu} onChange={(event) => setNameGu(event.target.value)} required /></Field>
          <Field label={t('field.nameEn')}><TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} required /></Field>
          <div className="self-end"><Button type="submit">{t('action.create')}</Button></div>
        </form>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
      <DataTable headers={[t('field.group'), t('field.nameGu'), t('field.nameEn'), t('field.currency')]}>
        {accounts.data?.items.map((account) => (
          <tr key={account.id}>
            <td className="px-3 py-3">{t(`group.${account.group}` as MessageKey)}</td>
            <td className="px-3 py-3">{account.nameGu}</td>
            <td className="px-3 py-3">{account.nameEn}</td>
            <td className="px-3 py-3">{account.code ?? t('status.policyPending')}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function JournalsPage() {
  const { t, language } = useI18n();
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const journals = useQuery({
    queryKey: ['journals', page],
    queryFn: () => api<{ items: Journal[]; total: number; pageSize: number }>(`/api/v1/journals?page=${page}&pageSize=25`),
  });
  if (journals.isLoading) return <Skeleton />;
  if (journals.isError) return <ErrorNote text={failText(journals.error, language)} onRetry={() => journals.refetch()} />;
  return (
    <Page title={t('journals.title')} action={can('journal.create') ? <Link to="/journals/new"><Button>{t('journals.new')}</Button></Link> : null}>
      <p className="text-sm text-muted">{t('journals.immutable')}</p>
      {!journals.data?.items.length ? <EmptyState text={t('journals.empty')} /> : (
        <DataTable headers={[t('field.memo'), t('field.kind'), t('field.status'), t('field.date')]}>
          {journals.data.items.map((item) => (
            <tr key={item.id} className="hover:bg-paper">
              <td className="px-3 py-3"><Link to={`/journals/${item.id}`}>{item.number ?? item.memo}</Link></td>
              <td className="px-3 py-3">{item.kind}</td>
              <td className="px-3 py-3"><Badge tone={item.status === 'POSTED' ? 'posted' : 'draft'}>{item.status === 'POSTED' ? t('status.posted') : t('status.draft')}</Badge></td>
              <td className="px-3 py-3">{formatWhen(item.createdAt, language)}</td>
            </tr>
          ))}
        </DataTable>
      )}
      <div className="flex items-center gap-3">
        <Button variant="quiet" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{t('table.previous')}</Button>
        <span className="num">{page}</span>
        <Button variant="quiet" disabled={!journals.data || page * journals.data.pageSize >= journals.data.total} onClick={() => setPage((value) => value + 1)}>{t('table.next')}</Button>
      </div>
    </Page>
  );
}

function blankLine(): Line {
  return { accountId: '', debit: '0.00', credit: '0.00', currencyCode: 'INR' };
}

export function JournalCreatePage() {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: () => api<{ items: Account[] }>('/api/v1/accounts') });
  const currencies = useQuery({ queryKey: ['currencies'], queryFn: () => api<{ items: Array<{ code: string; active: boolean }> }>('/api/v1/currencies') });
  const [kind, setKind] = useState<(typeof KINDS)[number]>('MANUAL');
  const [memo, setMemo] = useState('');
  const [taxChoice, setTaxChoice] = useState<'LUT_WITHOUT_IGST' | 'IGST_PAYABLE' | 'TDS'>('LUT_WITHOUT_IGST');
  const [lines, setLines] = useState<Line[]>([blankLine(), blankLine()]);
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: () =>
      api<{ id: string }>('/api/v1/journals', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          memo,
          taxChoice: kind === 'TAX' ? taxChoice : null,
          lines,
        }),
      }),
    onSuccess: (journal) => navigate(`/journals/${journal.id}`),
    onError: (reason) => setError(failText(reason, language)),
  });

  function updateLine(index: number, patch: Partial<Line>) {
    setLines((current) => current.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)));
  }

  if (accounts.isLoading || currencies.isLoading) return <Skeleton />;
  return (
    <Page title={t('journals.new')}>
      {kind !== 'MANUAL' ? <p className="text-sm text-warning">{t('journal.blocked')}</p> : null}
      {kind === 'TAX' ? <p className="text-sm text-muted">{t('journal.taxNote')}</p> : null}
      <Card>
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={t('field.kind')}>
              <SelectInput value={kind} onChange={(event) => setKind(event.target.value as (typeof KINDS)[number])}>
                {KINDS.map((item) => <option key={item}>{item}</option>)}
              </SelectInput>
            </Field>
            {kind === 'TAX' ? (
              <Field label={t('field.kind')}>
                <SelectInput value={taxChoice} onChange={(event) => setTaxChoice(event.target.value as typeof taxChoice)}>
                  <option value="LUT_WITHOUT_IGST">LUT વગર IGST</option>
                  <option value="IGST_PAYABLE">IGST ચુકવણી</option>
                  <option value="TDS">TDS</option>
                </SelectInput>
              </Field>
            ) : null}
          </div>
          <Field label={t('field.memo')}><TextArea value={memo} onChange={(event) => setMemo(event.target.value)} required /></Field>
          {lines.map((line, index) => (
            <div key={index} className="grid gap-3 border-t border-line pt-3 md:grid-cols-4">
              <Field label={t('field.account')}>
                <SelectInput value={line.accountId} onChange={(event) => updateLine(index, { accountId: event.target.value })} required>
                  <option value="" />
                  {accounts.data?.items.map((account) => (
                    <option key={account.id} value={account.id}>{language === 'gu' ? account.nameGu : account.nameEn}</option>
                  ))}
                </SelectInput>
              </Field>
              <Field label={t('field.debit')}><TextInput className="num text-right" value={line.debit} onChange={(event) => updateLine(index, { debit: event.target.value })} /></Field>
              <Field label={t('field.credit')}><TextInput className="num text-right" value={line.credit} onChange={(event) => updateLine(index, { credit: event.target.value })} /></Field>
              <Field label={t('field.currency')}>
                <SelectInput value={line.currencyCode} onChange={(event) => updateLine(index, { currencyCode: event.target.value })}>
                  {currencies.data?.items.filter((item) => item.active).map((item) => <option key={item.code}>{item.code}</option>)}
                </SelectInput>
              </Field>
            </div>
          ))}
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="quiet" onClick={() => setLines((current) => [...current, blankLine()])}>{t('action.addLine')}</Button>
            {lines.length > 2 ? <Button type="button" variant="quiet" onClick={() => setLines((current) => current.slice(0, -1))}>{t('action.removeLine')}</Button> : null}
            <Button type="submit">{t('action.save')}</Button>
          </div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </form>
      </Card>
    </Page>
  );
}

export function JournalDetailPage() {
  const { id = '' } = useParams();
  const { t, language } = useI18n();
  const { can } = useAuth();
  const client = useQueryClient();
  const journal = useQuery({ queryKey: ['journal', id], queryFn: () => api<Journal>(`/api/v1/journals/${id}`) });
  const [postOpen, setPostOpen] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const post = useMutation({
    mutationFn: () => api<Journal>(`/api/v1/journals/${id}/post`, { method: 'POST', body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }) }),
    onSuccess: () => {
      setPostOpen(false);
      void client.invalidateQueries({ queryKey: ['journal', id] });
    },
    onError: (reasonError) => setError(failText(reasonError, language)),
  });
  const reverse = useMutation({
    mutationFn: () => api<Journal>(`/api/v1/journals/${id}/reverse`, { method: 'POST', body: JSON.stringify({ reason, idempotencyKey: crypto.randomUUID() }) }),
    onSuccess: (created) => navigateSafe(created.id),
    onError: (reasonError) => setError(failText(reasonError, language)),
  });
  const remove = useMutation({
    mutationFn: () => api(`/api/v1/journals/${id}`, { method: 'DELETE' }),
    onSuccess: () => navigateSafe(null),
  });
  const navigate = useNavigate();
  function navigateSafe(next: string | null) {
    if (next) navigate(`/journals/${next}`);
    else navigate('/journals');
  }
  if (journal.isLoading) return <Skeleton />;
  if (journal.isError || !journal.data) return <ErrorNote text={failText(journal.error, language)} />;
  const row = journal.data;
  const posted = row.status === 'POSTED';
  return (
    <Page title={row.number ?? row.memo}>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={posted ? 'posted' : 'draft'}>{posted ? t('status.posted') : t('status.draft')}</Badge>
        <span className="text-sm text-muted">{row.kind}</span>
        {row.taxChoice ? <span className="text-sm">{row.taxChoice}</span> : null}
        <Badge tone="pending">{t('period.note')}</Badge>
      </div>
      <p className="text-sm text-muted">{t('journals.immutable')}</p>
      {row.taxRate === null && row.kind === 'TAX' ? <p className="text-sm">{t('journal.taxNote')}</p> : null}
      <Card>
        <p className="mb-4">{row.memo}</p>
        <DataTable headers={[t('field.account'), t('field.debit'), t('field.credit'), t('field.currency')]}>
          {row.lines.map((line) => (
            <tr key={line.id}>
              <td className="px-3 py-3">{language === 'gu' ? line.accountNameGu : line.accountNameEn}</td>
              <td className="num px-3 py-3 text-right">{formatAmount(line.debit)}</td>
              <td className="num px-3 py-3 text-right">{formatAmount(line.credit)}</td>
              <td className="px-3 py-3">{line.currencyCode}{line.fxRate ? ` · ${line.fxRate}` : ''}</td>
            </tr>
          ))}
        </DataTable>
        {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}
        <div className="mt-4 flex flex-wrap gap-3">
          {!posted && row.kind === 'MANUAL' && can('journal.post') ? <Button onClick={() => setPostOpen(true)}>{t('action.post')}</Button> : null}
          {!posted && row.kind !== 'MANUAL' ? <Badge tone="pending">{t('journal.blocked')}</Badge> : null}
          {posted && can('journal.reverse') && !row.reversedBy ? <Button variant="quiet" onClick={() => setReverseOpen(true)}>{t('action.reverse')}</Button> : null}
          {!posted && can('journal.create') ? <Button variant="quiet" onClick={() => remove.mutate()}>{t('action.deleteDraft')}</Button> : null}
        </div>
        {row.reversalOf ? <p className="mt-4 text-sm"><Link to={`/journals/${row.reversalOf.id}`}>{row.reversalOf.number}</Link></p> : null}
        {row.reversedBy ? <p className="mt-4 text-sm"><Link to={`/journals/${row.reversedBy.id}`}>{row.reversedBy.number}</Link></p> : null}
      </Card>
      <Modal open={postOpen} title={t('action.post')} onOpenChange={setPostOpen}>
        <p className="mb-4 text-sm">{t('journal.postConfirm')}</p>
        <Button onClick={() => post.mutate()}>{t('confirm.doPost')}</Button>
      </Modal>
      <Modal open={reverseOpen} title={t('action.reverse')} onOpenChange={setReverseOpen}>
        <p className="mb-4 text-sm">{t('journal.reverseConfirm')}</p>
        <Field label={t('field.reason')}><TextArea value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
        <Button className="mt-4" onClick={() => reverse.mutate()}>{t('confirm.doReverse')}</Button>
      </Modal>
    </Page>
  );
}

export function LedgerPage() {
  const { t, language } = useI18n();
  const ledger = useQuery({
    queryKey: ['ledger'],
    queryFn: () => api<{ valuation: string; profit: string; items: Array<{ accountId: string; nameGu: string; nameEn: string; reportTag: string | null; debit: string; credit: string; netDebit: string }> }>('/api/v1/ledger/trial-balance'),
  });
  if (ledger.isLoading) return <Skeleton />;
  if (ledger.isError || !ledger.data) return <ErrorNote text={failText(ledger.error, language)} />;
  const receivable = ledger.data.items.find((item) => item.reportTag === 'receivable');
  const payable = ledger.data.items.find((item) => item.reportTag === 'payable');
  return (
    <Page title={t('ledger.title')}>
      <p className="text-sm text-muted">{t('ledger.fromJournal')}</p>
      <div className="flex flex-wrap gap-3">
        <Badge tone="pending">{t('status.policyPending')} · {ledger.data.valuation}</Badge>
        <Badge tone="pending">{t('dashboard.noProfit')}</Badge>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-medium">{t('ledger.receivable')}</h2>
          <p className="num mt-2 text-right text-lg">{receivable ? formatAmount(receivable.netDebit) : '0.00'}</p>
        </Card>
        <Card>
          <h2 className="font-medium">{t('ledger.payable')}</h2>
          <p className="num mt-2 text-right text-lg">{payable ? formatAmount(payable.netDebit) : '0.00'}</p>
        </Card>
      </div>
      <DataTable headers={[t('field.account'), t('field.debit'), t('field.credit')]}>
        {ledger.data.items.map((item) => (
          <tr key={item.accountId}>
            <td className="px-3 py-3">{language === 'gu' ? item.nameGu : item.nameEn}</td>
            <td className="num px-3 py-3 text-right">{formatAmount(item.debit)}</td>
            <td className="num px-3 py-3 text-right">{formatAmount(item.credit)}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function BankPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: () => api<{ items: Account[] }>('/api/v1/accounts') });
  const lines = useQuery({ queryKey: ['bank'], queryFn: () => api<{ cashBalance: string; items: Array<{ id: string; bookedOn: string; description: string; amount: string; currencyCode: string; journalLineId: string | null; differencePosting: string }> }>('/api/v1/bank-lines') });
  const assets = accounts.data?.items.filter((item) => item.group === 'ASSET') ?? [];
  const [accountId, setAccountId] = useState('');
  const [bookedOn, setBookedOn] = useState('2026-12-11');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('0.00');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/bank-lines', { method: 'POST', body: JSON.stringify({ accountId: accountId || assets[0]?.id, bookedOn, description, amount, currencyCode: 'INR' }) }),
    onSuccess: () => {
      setDescription('');
      void client.invalidateQueries({ queryKey: ['bank'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (lines.isLoading || accounts.isLoading) return <Skeleton />;
  return (
    <Page title={t('bank.title')}>
      <p className="text-sm text-muted">{t('bank.noSecondBalance')}</p>
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
          <Field label={t('field.account')}>
            <SelectInput value={accountId || assets[0]?.id || ''} onChange={(event) => setAccountId(event.target.value)}>
              {assets.map((account) => <option key={account.id} value={account.id}>{language === 'gu' ? account.nameGu : account.nameEn}</option>)}
            </SelectInput>
          </Field>
          <Field label={t('field.date')}><TextInput type="date" value={bookedOn} onChange={(event) => setBookedOn(event.target.value)} /></Field>
          <Field label={t('field.description')}><TextInput value={description} onChange={(event) => setDescription(event.target.value)} required /></Field>
          <Field label={t('field.amount')}><TextInput className="num text-right" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
          <Button type="submit">{t('action.save')}</Button>
        </form>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
      {!lines.data?.items.length ? <EmptyState text={t('bank.noSecondBalance')} /> : (
        <DataTable headers={[t('field.date'), t('field.description'), t('field.amount'), t('status.policyPending')]}>
          {lines.data.items.map((item) => (
            <tr key={item.id}>
              <td className="px-3 py-3">{item.bookedOn}</td>
              <td className="px-3 py-3">{item.description}</td>
              <td className="num px-3 py-3 text-right">{formatAmount(item.amount)} {item.currencyCode}</td>
              <td className="px-3 py-3">{item.differencePosting}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </Page>
  );
}

export function FxPage() {
  const { t, language } = useI18n();
  const client = useQueryClient();
  const captures = useQuery({ queryKey: ['fx'], queryFn: () => api<{ formula: string; items: Array<{ id: string; currencyCode: string; rate: string; sourceName: string; capturedAt: string; enteredAt: string }> }>('/api/v1/fx-captures') });
  const currencies = useQuery({ queryKey: ['currencies'], queryFn: () => api<{ items: Array<{ code: string }> }>('/api/v1/currencies') });
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [rate, setRate] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [capturedAt, setCapturedAt] = useState('2026-12-11T09:00');
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: () => api('/api/v1/fx-captures', { method: 'POST', body: JSON.stringify({ currencyCode, rate, sourceName, capturedAt: new Date(capturedAt).toISOString() }) }),
    onSuccess: () => {
      setRate('');
      setSourceName('');
      void client.invalidateQueries({ queryKey: ['fx'] });
    },
    onError: (reason) => setError(failText(reason, language)),
  });
  if (captures.isLoading) return <Skeleton />;
  return (
    <Page title={t('fx.title')}>
      <p className="text-sm text-muted">{t('fx.humanOnly')}</p>
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
          <Field label={t('field.currency')}>
            <SelectInput value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value)}>
              {currencies.data?.items.filter((item) => item.code !== 'INR').map((item) => <option key={item.code}>{item.code}</option>)}
            </SelectInput>
          </Field>
          <Field label={t('field.rate')}><TextInput value={rate} onChange={(event) => setRate(event.target.value)} required /></Field>
          <Field label={t('field.source')}><TextInput value={sourceName} onChange={(event) => setSourceName(event.target.value)} required /></Field>
          <Field label={t('field.capturedAt')}><TextInput type="datetime-local" value={capturedAt} onChange={(event) => setCapturedAt(event.target.value)} required /></Field>
          <Button type="submit">{t('action.save')}</Button>
        </form>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
      <DataTable headers={[t('field.currency'), t('field.rate'), t('field.source'), t('field.capturedAt')]}>
        {captures.data?.items.map((item) => (
          <tr key={item.id}>
            <td className="px-3 py-3">{item.currencyCode}</td>
            <td className="num px-3 py-3 text-right">{item.rate}</td>
            <td className="px-3 py-3">{item.sourceName}</td>
            <td className="px-3 py-3">{formatWhen(item.capturedAt, language)}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}

export function PoliciesPage() {
  const { t, language } = useI18n();
  const policies = useQuery({ queryKey: ['policies'], queryFn: () => api<{ canApprove: boolean; items: Array<{ key: string; approved: boolean; noteGu: string; noteEn: string }> }>('/api/v1/policies') });
  if (policies.isLoading) return <Skeleton />;
  return (
    <Page title={t('policies.title')}>
      <p className="text-sm text-muted">{t('policies.disabled')}</p>
      <DataTable headers={[t('field.kind'), t('status.policyPending'), t('field.memo')]}>
        {policies.data?.items.map((item) => (
          <tr key={item.key}>
            <td className="px-3 py-3">{item.key}</td>
            <td className="px-3 py-3">{item.approved ? t('common.yes') : t('common.no')}</td>
            <td className="px-3 py-3">{language === 'gu' ? item.noteGu : item.noteEn}</td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}
