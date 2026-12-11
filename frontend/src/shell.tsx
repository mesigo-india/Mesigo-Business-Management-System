import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api } from './api';
import { useAuth } from './auth';
import { useI18n } from './i18n';
import type { MessageKey } from './i18n/messages';
import { Button } from './ui';

type NavItem = { to: string; label: MessageKey; section: 'foundation' | 'accounting'; permission?: string };

const NAV: NavItem[] = [
  { to: '/', label: 'nav.dashboard', section: 'foundation' },
  { to: '/company', label: 'nav.company', section: 'foundation', permission: 'company.read' },
  { to: '/registrations', label: 'nav.registrations', section: 'foundation', permission: 'registration.read' },
  { to: '/users', label: 'nav.users', section: 'foundation', permission: 'users.read' },
  { to: '/roles', label: 'nav.roles', section: 'foundation', permission: 'roles.read' },
  { to: '/currencies', label: 'nav.currencies', section: 'foundation', permission: 'currency.read' },
  { to: '/sequences', label: 'nav.sequences', section: 'foundation', permission: 'sequence.read' },
  { to: '/audit', label: 'nav.audit', section: 'foundation', permission: 'audit.read' },
  { to: '/preferences', label: 'nav.preferences', section: 'foundation' },
  { to: '/accounts', label: 'nav.accounts', section: 'accounting', permission: 'account.read' },
  { to: '/journals', label: 'nav.journals', section: 'accounting', permission: 'journal.read' },
  { to: '/ledger', label: 'nav.ledger', section: 'accounting', permission: 'ledger.read' },
  { to: '/bank', label: 'nav.bank', section: 'accounting', permission: 'bank.read' },
  { to: '/fx', label: 'nav.fx', section: 'accounting', permission: 'fx.read' },
  { to: '/policies', label: 'nav.policies', section: 'accounting', permission: 'policy.read' },
];

export function Shell() {
  const { t, language, setLanguage, theme, setTheme } = useI18n();
  const { user, can, setUser } = useAuth();
  const navigate = useNavigate();
  const [openNav, setOpenNav] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState('');
  const items = NAV.filter((item) => !item.permission || can(item.permission));
  const found = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => t(item.label).toLowerCase().includes(needle));
  }, [items, query, t]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPalette(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function savePreference(next: { language?: 'gu' | 'en'; theme?: 'light' | 'dark' }) {
    if (next.language) setLanguage(next.language);
    if (next.theme) setTheme(next.theme);
    const saved = await api<typeof user>('/api/v1/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(next),
    });
    if (saved) setUser(saved);
  }

  async function logout() {
    await api('/api/v1/auth/logout', { method: 'POST' });
    setUser(null);
    navigate('/login');
  }

  function go(to: string) {
    setPalette(false);
    setOpenNav(false);
    setQuery('');
    navigate(to);
  }

  const sidebar = (
    <aside className="flex h-full w-60 flex-col border-r border-line bg-surface">
      <div className="border-b border-line px-4 py-5">
        <p className="text-lg font-semibold">MESIGO</p>
        <p className="text-xs text-muted">Ahmedabad</p>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-4">
        {(['foundation', 'accounting'] as const).map((section) => (
          <div key={section} className="mb-4">
            <p className="px-2 pb-2 text-xs text-muted">{t(section === 'foundation' ? 'nav.foundation' : 'nav.accounting')}</p>
            {items
              .filter((item) => item.section === section)
              .map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setOpenNav(false)}
                  className={({ isActive }) =>
                    `mb-1 block rounded-control border-l-2 px-3 py-2 text-sm ${isActive ? 'border-accent bg-paper font-medium' : 'border-transparent'}`
                  }
                >
                  {t(item.label)}
                </NavLink>
              ))}
          </div>
        ))}
      </nav>
    </aside>
  );

  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="md:hidden">{openNav ? <div className="fixed inset-0 z-30 bg-ink/40" onClick={() => setOpenNav(false)} /> : null}</div>
      <div className={`fixed inset-y-0 left-0 z-40 md:hidden ${openNav ? 'block' : 'hidden'}`}>{sidebar}</div>
      <div className="hidden md:fixed md:inset-y-0 md:flex">{sidebar}</div>
      <div className="md:pl-60">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-paper px-4 py-3">
          <Button variant="quiet" className="md:hidden" onClick={() => setOpenNav(true)}>
            {t('shell.menu')}
          </Button>
          <button className="min-w-0 flex-1 rounded-control border border-line bg-surface px-3 py-2 text-left text-sm text-muted" onClick={() => setPalette(true)}>
            {t('palette.placeholder')}
          </button>
          <div className="flex items-center gap-2 text-sm">
            <button className={language === 'gu' ? 'font-semibold' : 'text-muted'} onClick={() => void savePreference({ language: 'gu' })}>
              ગુજરાતી
            </button>
            <span className="text-muted">|</span>
            <button className={language === 'en' ? 'font-semibold' : 'text-muted'} onClick={() => void savePreference({ language: 'en' })}>
              English
            </button>
          </div>
          <button className="rounded-control border border-line px-3 py-2 text-sm" onClick={() => void savePreference({ theme: theme === 'light' ? 'dark' : 'light' })}>
            {theme === 'light' ? t('field.theme.dark') : t('field.theme.light')}
          </button>
          <span className="hidden text-sm sm:inline">{user?.name}</span>
          <Button variant="quiet" onClick={() => void logout()}>
            {t('action.logout')}
          </Button>
        </header>
        <main className="p-4 md:p-8">
          <Outlet />
        </main>
      </div>
      <Dialog.Root open={palette} onOpenChange={setPalette}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-ink/40" />
          <Dialog.Content className="fixed left-1/2 top-24 w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 rounded-card bg-surface p-4">
            <Dialog.Title className="sr-only">{t('action.search')}</Dialog.Title>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && found[0]) go(found[0].to);
              }}
              placeholder={t('palette.placeholder')}
              className="w-full rounded-control border border-line bg-paper px-3 py-2"
            />
            <ul className="mt-3 max-h-80 overflow-auto">
              {found.map((item) => (
                <li key={item.to}>
                  <button className="w-full rounded-control px-3 py-2 text-left hover:bg-paper" onClick={() => go(item.to)}>
                    {t(item.label)}
                  </button>
                </li>
              ))}
            </ul>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
