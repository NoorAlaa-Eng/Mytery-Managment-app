import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { mockFetch, sessionPayload, successBody } from '../test/harness';

const overview = {
  period: { from: null, to: '2026-12-11' },
  receivables: {
    invoiced: 17950,
    invoiceCount: 5,
    collected: 9200,
    appliedToInvoicesInPeriod: 9200,
    outstanding: 8750,
    overdue: 1800,
    overdueCount: 1,
    openInvoiceCount: 4,
    draftCount: 1,
    voidCount: 1,
    ageing: [
      { bucket: 'current', amount: 6950, invoiceCount: 3 },
      { bucket: '1-30', amount: 1800, invoiceCount: 1 },
      { bucket: '31-60', amount: 0, invoiceCount: 0 },
      { bucket: '61+', amount: 0, invoiceCount: 0 },
    ],
  },
  payables: { shopperFees: 9300, shopperPaid: 4150, shopperPending: 1250, shopperOutstanding: 5150 },
  profitability: {
    grossMarginCollected: -100,
    grossMarginInvoiced: 8650,
    generalServiceRevenue: 1250,
    campaignAttributedRevenue: 16700,
  },
};

const campaigns = [
  {
    campaignId: 1,
    campaignName: 'Electronics Advisory & Product Knowledge Audit',
    campaignStatus: 'active',
    startDate: '2026-12-01',
    endDate: '2027-01-20',
    brandId: 1,
    brandName: 'B.TECH',
    invoicedRevenue: 4500,
    collectedRevenue: 2142.86,
    outstandingReceivable: 2357.14,
    shopperCostTotal: 2400,
    shopperPaidTotal: 1200,
    shopperPendingTotal: 0,
    shopperOutstanding: 1200,
    grossMarginCollected: -257.14,
    grossMarginInvoiced: 2100,
  },
];

function renderRoute(path, session, routes = {}) {
  mockFetch({
    'GET /auth/me': { body: successBody(session) },
    'GET /health': { body: successBody({ api: 'ok', database: 'connected', latencyMs: 1, timestamp: '2026-12-11T00:00:00.000Z' }) },
    ...routes,
  });

  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('financial surfaces', () => {
  it('separates incoming, outgoing and margin on the overview', async () => {
    renderRoute('/financials', sessionPayload('finance_officer'), {
      'GET /financials/overview': { body: successBody(overview) },
    });

    expect(await screen.findByRole('heading', { name: 'Incoming — accounts receivable' })).toBeInTheDocument();
    expect(screen.getByText('EGP 17,950.00')).toBeInTheDocument();
    expect(screen.getByText('EGP 8,750.00')).toBeInTheDocument();
    expect(screen.getByText('Outgoing — accounts payable')).toBeInTheDocument();
    expect(screen.getByText('Gross campaign margin')).toBeInTheDocument();
    expect(screen.getByText('Margin on collected revenue')).toBeInTheDocument();
    expect(screen.getByText(/gross margin, not profit/)).toBeInTheDocument();
  });

  it('shows both margins per campaign and never attributes general services', async () => {
    renderRoute('/profitability', sessionPayload('finance_officer'), {
      'GET /financials/campaigns': { body: successBody(campaigns) },
      'GET /financials/clients': { body: successBody([{ brandId: 1, brandName: 'B.TECH', status: 'active' }]) },
    });

    expect(await screen.findByRole('heading', { name: 'Campaign profitability' })).toBeInTheDocument();
    expect(await screen.findByText('Margin (collected)')).toBeInTheDocument();
    expect(screen.getByText('Margin (invoiced)')).toBeInTheDocument();
    expect(screen.getByText('EGP 2,142.86')).toBeInTheDocument();
    expect(screen.getByText(/General service lines without a campaign stay unattributed/)).toBeInTheDocument();
  });

  it('refuses the financial area to a role without the permission', async () => {
    renderRoute('/financials', sessionPayload('campaign_manager'));

    expect(await screen.findByRole('heading', { name: 'Not available for your role' })).toBeInTheDocument();
    expect(screen.getByText('financial_reports.read', { exact: false })).toBeInTheDocument();
  });
});
