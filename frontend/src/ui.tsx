import * as Dialog from '@radix-ui/react-dialog';
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { useI18n } from './i18n';

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'quiet' }) {
  const styles =
    variant === 'primary'
      ? 'bg-accent text-[var(--accent-ink)]'
      : 'border border-line bg-surface text-ink';
  return (
    <button
      className={`rounded-control px-4 py-2 text-sm font-medium disabled:opacity-50 ${styles} ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-danger">{error}</span> : null}
    </label>
  );
}

const control = 'w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput(
  { className = '', ...props },
  ref,
) {
  return <input ref={ref} className={`${control} ${className}`} {...props} />;
});

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea(
  props,
  ref,
) {
  return <textarea ref={ref} className={control} {...props} />;
});

export const SelectInput = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function SelectInput(
  props,
  ref,
) {
  return <select ref={ref} className={control} {...props} />;
});

export function Badge({ tone, children }: { tone: 'draft' | 'posted' | 'pending' | 'danger'; children: ReactNode }) {
  const color = {
    draft: 'text-warning',
    posted: 'text-success',
    pending: 'text-warning',
    danger: 'text-danger',
  }[tone];
  return <span className={`rounded-control border border-line px-2 py-1 text-xs ${color}`}>{children}</span>;
}

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{title}</h1>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-card border border-line bg-surface p-4 md:p-6">{children}</div>;
}

export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line px-4 py-10 text-center text-muted">
      <p>{text}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton() {
  return <div className="h-24 animate-pulse rounded-card bg-line" aria-hidden="true" />;
}

export function ErrorNote({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="rounded-control border border-line bg-surface p-4 text-danger">
      <p>{text}</p>
      {onRetry ? (
        <Button variant="quiet" className="mt-3" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      ) : null}
    </div>
  );
}

export function DataTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="min-w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-surface">
          <tr>
            {headers.map((header) => (
              <th key={header} className="border-b border-line px-3 py-3 text-left font-medium text-muted">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Modal({
  open,
  title,
  onOpenChange,
  children,
}: {
  open: boolean;
  title: string;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-ink/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-card bg-surface p-6 text-ink">
          <Dialog.Title className="mb-3 text-lg font-semibold">{title}</Dialog.Title>
          {children}
          <Dialog.Close className="sr-only">{t('action.close')}</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
