import { Route, Routes } from 'react-router-dom';
import AppShell from './layouts/AppShell';
import { RequireAuth, RequirePermission } from './auth/guards';
import { ROUTE_PERMISSIONS } from './auth/permissions';
import LoginPage from './pages/LoginPage';
import ActivatePage from './pages/ActivatePage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AssignmentsPage from './pages/AssignmentsPage';
import BranchesPage from './pages/BranchesPage';
import BrandsPage from './pages/BrandsPage';
import CampaignDetailPage from './pages/CampaignDetailPage';
import CampaignProfitabilityPage from './pages/CampaignProfitabilityPage';
import CampaignsPage from './pages/CampaignsPage';
import ClientPaymentsPage from './pages/ClientPaymentsPage';
import CriteriaPage from './pages/CriteriaPage';
import DashboardPage from './pages/DashboardPage';
import EmployeesPage from './pages/EmployeesPage';
import FinancialOverviewPage from './pages/FinancialOverviewPage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import InvoicesPage from './pages/InvoicesPage';
import NotFoundPage from './pages/NotFoundPage';
import PaymentsPage from './pages/PaymentsPage';
import ReceivablesPage from './pages/ReceivablesPage';
import ReviewsPage from './pages/ReviewsPage';
import ShoppersPage from './pages/ShoppersPage';
import VisitDetailPage from './pages/VisitDetailPage';
import VisitsPage from './pages/VisitsPage';

function guarded(permission, element) {
  return <RequirePermission permission={permission}>{element}</RequirePermission>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/activate" element={<ActivatePage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        element={(
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        )}
      >
        <Route index element={guarded(ROUTE_PERMISSIONS.dashboard, <DashboardPage />)} />
        <Route path="campaigns" element={guarded(ROUTE_PERMISSIONS.campaigns, <CampaignsPage />)} />
        <Route path="campaigns/:id" element={guarded(ROUTE_PERMISSIONS.campaigns, <CampaignDetailPage />)} />
        <Route path="assignments" element={guarded(ROUTE_PERMISSIONS.assignments, <AssignmentsPage />)} />
        <Route path="visits" element={guarded(ROUTE_PERMISSIONS.visits, <VisitsPage />)} />
        <Route path="visits/:id" element={guarded(ROUTE_PERMISSIONS.visits, <VisitDetailPage />)} />
        <Route path="reviews" element={guarded(ROUTE_PERMISSIONS.reviews, <ReviewsPage />)} />
        <Route path="payments" element={guarded(ROUTE_PERMISSIONS.payments, <PaymentsPage />)} />
        <Route path="financials" element={guarded(ROUTE_PERMISSIONS.financialOverview, <FinancialOverviewPage />)} />
        <Route path="invoices" element={guarded(ROUTE_PERMISSIONS.invoices, <InvoicesPage />)} />
        <Route path="invoices/:id" element={guarded(ROUTE_PERMISSIONS.invoices, <InvoiceDetailPage />)} />
        <Route path="client-payments" element={guarded(ROUTE_PERMISSIONS.clientPayments, <ClientPaymentsPage />)} />
        <Route path="receivables" element={guarded(ROUTE_PERMISSIONS.receivables, <ReceivablesPage />)} />
        <Route path="profitability" element={guarded(ROUTE_PERMISSIONS.profitability, <CampaignProfitabilityPage />)} />
        <Route path="brands" element={guarded(ROUTE_PERMISSIONS.brands, <BrandsPage />)} />
        <Route path="branches" element={guarded(ROUTE_PERMISSIONS.branches, <BranchesPage />)} />
        <Route path="shoppers" element={guarded(ROUTE_PERMISSIONS.shoppers, <ShoppersPage />)} />
        <Route path="employees" element={guarded(ROUTE_PERMISSIONS.employees, <EmployeesPage />)} />
        <Route path="criteria" element={guarded(ROUTE_PERMISSIONS.criteria, <CriteriaPage />)} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
