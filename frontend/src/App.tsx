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
  CountriesPage,
  GradesPage,
  IncotermsPage,
  PacksPage,
  PartiesPage,
  PartyDetailPage,
  ProductsPage,
  RulesPage,
  TermsPage,
  UnitsPage,
  VarietiesPage,
  WarehousesPage,
} from './pages/masters';
import { FollowUpsPage, InquiriesPage, InquiryDetailPage, OrdersPage } from './pages/sales';
import { PurchasePage } from './pages/purchase';
import { StockPage } from './pages/stock';
import { InspectionsPage } from './pages/quality';
import { ShipmentsPage } from './pages/export';
import { DocumentsPage } from './pages/documents';
import { PostingPage } from './pages/posting';
import { ReportsPage } from './pages/reports';
import { LogisticsPage } from './pages/logistics';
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
          <Route path="/parties" element={<PartiesPage />} />
          <Route path="/parties/:id" element={<PartyDetailPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/grades" element={<GradesPage />} />
          <Route path="/varieties" element={<VarietiesPage />} />
          <Route path="/units" element={<UnitsPage />} />
          <Route path="/packs" element={<PacksPage />} />
          <Route path="/warehouses" element={<WarehousesPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/incoterms" element={<IncotermsPage />} />
          <Route path="/countries" element={<CountriesPage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/inquiries" element={<InquiriesPage />} />
          <Route path="/inquiries/:id" element={<InquiryDetailPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/follow-ups" element={<FollowUpsPage />} />
          <Route path="/purchase" element={<PurchasePage />} />
          <Route path="/stock" element={<StockPage />} />
          <Route path="/inspections" element={<InspectionsPage />} />
          <Route path="/shipments" element={<ShipmentsPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/logistics" element={<LogisticsPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/journals" element={<JournalsPage />} />
          <Route path="/journals/new" element={<JournalCreatePage />} />
          <Route path="/journals/:id" element={<JournalDetailPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/bank" element={<BankPage />} />
          <Route path="/fx" element={<FxPage />} />
          <Route path="/policies" element={<PoliciesPage />} />
          <Route path="/posting" element={<PostingPage />} />
          <Route path="/reports" element={<ReportsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </QueryClientProvider>
  );
}
