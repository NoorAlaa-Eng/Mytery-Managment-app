import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { errorBody, mockFetch, sessionPayload, successBody } from '../test/harness';

const baseSummary = {
  generatedAt: '2026-12-11T00:00:00.000Z',
  counts: {
    brands: 8,
    branches: 16,
    campaigns: 9,
    shoppers: 10,
    assignments: 9,
    openAssignments: 3,
    visits: 10,
    reviews: 8,
    activeCampaigns: 4,
    overdueAssignments: 1,
    visitsAwaitingReview: 2,
    reportsRequiringCorrections: 1,
  },
  campaignsByStatus: [{ status: 'active', count: 4 }],
  recentCampaigns: [],
  upcomingDeadlines: [
    { assignmentId: 1, shopper: 'Shopper A', campaign: 'Campaign A', branch: 'Branch A', deadline: '2026-12-20', status: 'assigned' },
  ],
  overdueAssignments: [],
};

function renderDashboard(session, summary) {
  mockFetch({
    'GET /auth/me': { body: successBody(session) },
    'GET /health': { body: successBody({ api: 'ok', database: 'connected', latencyMs: 1, timestamp: '2026-12-11T00:00:00.000Z' }) },
    'GET /dashboard/summary': { body: successBody(summary) },
  });

  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('dashboard financial data', () => {
  it('renders payment figures for a role that receives them', async () => {
    renderDashboard(sessionPayload('finance_officer'), {
      ...baseSummary,
      payments: { paidTotal: 4150, paidCount: 5, pendingTotal: 500, pendingCount: 1 },
      upcomingDeadlines: [{ ...baseSummary.upcomingDeadlines[0], feeAmount: 500 }],
    });

    expect(await screen.findByRole('heading', { name: 'Operations overview' })).toBeInTheDocument();
    expect(await screen.findByText('Paid to date')).toBeInTheDocument();
    expect(screen.getByText('Pending payments')).toBeInTheDocument();
    expect(screen.getByText('Fee')).toBeInTheDocument();
  });

  it('renders without financial fields for a role that does not receive them', async () => {
    renderDashboard(sessionPayload('quality_reviewer'), baseSummary);

    expect(await screen.findByRole('heading', { name: 'Operations overview' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Paid to date')).not.toBeInTheDocument());
    expect(screen.queryByText('Pending payments')).not.toBeInTheDocument();
    expect(screen.queryByText('Fee')).not.toBeInTheDocument();
    expect(screen.getByText(/Payment figures are not part of your role/i)).toBeInTheDocument();
    // Operational content is still shown.
    expect(screen.getByRole('heading', { name: 'Campaign pipeline' })).toBeInTheDocument();
  });

  it('shows the review queue count without payment content for a reviewer', async () => {
    renderDashboard(sessionPayload('quality_reviewer'), baseSummary);
    expect(await screen.findByText(/visits awaiting review/i)).toBeInTheDocument();
    expect(screen.queryByText(/4,150/)).not.toBeInTheDocument();
  });

  it('surfaces an authorization error as a readable state, not a blank page', async () => {
    mockFetch({
      'GET /auth/me': { body: successBody(sessionPayload('campaign_manager')) },
      'GET /health': { body: successBody({ api: 'ok' }) },
      'GET /dashboard/summary': { status: 403, body: errorBody('FORBIDDEN', 'Your role is not permitted to perform this action.') },
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Could not load the operations summary')).toBeInTheDocument();
  });
});
