import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ApiError } from './api';
import { useAuth } from './auth';
import {
  AccountsPage,
  BankPage,
  FxPage,
  JournalCreatePage,
  JournalDetailPage,
  JournalsPage,
  LedgerPage,
  PoliciesPage,
} from './pages/accounting';
import {
  AuditPage,
  CompanyPage,
  CurrenciesPage,
  DashboardPage,
  LoginPage,
  PreferencesPage,
  RegistrationsPage,
  RolesPage,
  SequencesPage,
  UsersPage,
} from './pages/foundation';
import { Shell } from './shell';
import { Skeleton } from './ui';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) => error instanceof ApiError && error.status >= 500 && count < 1,
    },
  },
});

function Guard() {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8"><Skeleton /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Shell />;
}

function Guest() {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8"><Skeleton /></div>;
  if (user) return <Navigate to="/" replace />;
  return <LoginPage />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path="/login" element={<Guest />} />
        <Route element={<Guard />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/company" element={<CompanyPage />} />
          <Route path="/registrations" element={<RegistrationsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/currencies" element={<CurrenciesPage />} />
          <Route path="/sequences" element={<SequencesPage />} />
          <Route path="/audit" element={<AuditPage />} />
          <Route path="/preferences" element={<PreferencesPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/journals" element={<JournalsPage />} />
          <Route path="/journals/new" element={<JournalCreatePage />} />
          <Route path="/journals/:id" element={<JournalDetailPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/bank" element={<BankPage />} />
          <Route path="/fx" element={<FxPage />} />
          <Route path="/policies" element={<PoliciesPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </QueryClientProvider>
  );
}
