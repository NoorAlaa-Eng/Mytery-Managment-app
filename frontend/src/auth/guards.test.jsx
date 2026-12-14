import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { AuthProvider } from './AuthContext';
import { visibleNavigationSections } from '../config/navigation';
import { ROLE_FIXTURES, errorBody, mockFetch, sessionPayload, successBody } from '../test/harness';

function renderApp(path, session) {
  mockFetch({
    'GET /auth/me': session
      ? { body: successBody(session) }
      : { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
    'GET /health': { body: successBody({ api: 'ok', database: 'connected', latencyMs: 1, timestamp: '2026-12-11T00:00:00.000Z' }) },
    'GET /dashboard/summary': {
      body: successBody({
        generatedAt: '2026-12-11T00:00:00.000Z',
        counts: { brands: 8, branches: 16, campaigns: 9, shoppers: 10, assignments: 9, openAssignments: 3, visits: 10, reviews: 8, activeCampaigns: 4, overdueAssignments: 0, visitsAwaitingReview: 1, reportsRequiringCorrections: 0 },
        campaignsByStatus: [{ status: 'active', count: 4 }],
        recentCampaigns: [],
        upcomingDeadlines: [{ assignmentId: 1, shopper: 'Shopper', campaign: 'Campaign', branch: 'Branch', deadline: '2026-12-20', status: 'assigned' }],
        overdueAssignments: [],
      }),
    },
    'GET *': { body: successBody([]), meta: { total: 0 } },
  });

  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('route protection', () => {
  it('redirects an anonymous visitor to the login screen', async () => {
    renderApp('/brands');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('renders the 403 state inside the shell for a role without the permission', async () => {
    renderApp('/brands', sessionPayload('quality_reviewer'));

    expect(await screen.findByRole('heading', { name: 'Not available for your role' })).toBeInTheDocument();
    // The shell stays usable: navigation is still rendered.
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
    expect(screen.getByText('Required permission:', { exact: false })).toHaveTextContent('brands.read');
  });

  it('shows the dashboard to every role that can read it', async () => {
    renderApp('/', sessionPayload('finance_officer'));
    expect(await screen.findByRole('heading', { name: 'Operations overview' })).toBeInTheDocument();
  });

  it('renders the not-found page for an unknown route', async () => {
    renderApp('/does-not-exist', sessionPayload('administrator'));
    expect(await screen.findByRole('heading', { name: 'That page does not exist.' })).toBeInTheDocument();
  });

  it('starts the next session at the dashboard after a deliberate sign-out', async () => {
    let session = sessionPayload('quality_reviewer');
    mockFetch({
      'GET /auth/me': () =>
        session
          ? { body: successBody(session) }
          : { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
      'POST /auth/login': {
        body: successBody({ employee: { employeeId: 100, role: 'reviewer' }, csrfToken: 'csrf-token' }),
      },
      'POST /auth/logout': { status: 204, body: null },
      'GET /dashboard/summary': {
        body: successBody({
          generatedAt: '2026-12-11T00:00:00.000Z',
          counts: { brands: 8, branches: 16, campaigns: 9, shoppers: 10, assignments: 9, openAssignments: 3, visits: 10, reviews: 8, activeCampaigns: 4, overdueAssignments: 0, visitsAwaitingReview: 1, reportsRequiringCorrections: 0 },
          campaignsByStatus: [{ status: 'active', count: 4 }],
          recentCampaigns: [],
          upcomingDeadlines: [],
          overdueAssignments: [],
        }),
      },
      'GET /health': { body: successBody({ api: 'ok', database: 'connected', latencyMs: 1, timestamp: '2026-12-11T00:00:00.000Z' }) },
      'GET *': { body: successBody([]), meta: { total: 0 } },
    });

    render(
      <MemoryRouter initialEntries={['/reviews']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Report reviews' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();

    session = sessionPayload('quality_reviewer');
    await userEvent.type(screen.getByLabelText(/work email/i), 'qa.quality_reviewer@demo-agency.test');
    await userEvent.type(screen.getByLabelText(/^password/i), 'a-long-test-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Operations overview' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Report reviews' })).not.toBeInTheDocument();
  });
});

describe('navigation filtering', () => {
  function visibleFor(role) {
    const fixture = ROLE_FIXTURES[role];
    const hasPermission = (permission) => fixture.permissions.includes(permission);
    return visibleNavigationSections({ hasPermission });
  }

  it('shows only the areas each role can read', () => {
    const reviewer = visibleFor('quality_reviewer').flatMap((section) => section.items.map((item) => item.label));
    expect(reviewer).toEqual(['Dashboard', 'Campaigns', 'Assignments', 'Visits', 'Report reviews', 'Shoppers', 'Evaluation criteria']);

    const finance = visibleFor('finance_officer').flatMap((section) => section.items.map((item) => item.label));
    expect(finance).toEqual([
      'Dashboard', 'Campaigns', 'Assignments', 'Visits',
      'Financial overview', 'Client invoices', 'Client payments', 'Receivables', 'Campaign profitability', 'Shopper payments',
    ]);

    const campaignManager = visibleFor('campaign_manager').flatMap((section) => section.items.map((item) => item.label));
    expect(campaignManager).not.toContain('Report reviews');
    expect(campaignManager).not.toContain('Shopper payments');
    expect(campaignManager).not.toContain('Client invoices');
    expect(campaignManager).not.toContain('Receivables');
    expect(campaignManager).not.toContain('Employees');
  });

  it('gives the administrator the staff directory and the manager read access only', () => {
    const admin = visibleFor('administrator').flatMap((section) => section.items.map((item) => item.label));
    expect(admin).toContain('Employees');
    expect(admin).toContain('Evaluation criteria');

    const manager = visibleFor('operations_manager').flatMap((section) => section.items.map((item) => item.label));
    expect(manager).toContain('Employees');
  });

  it('drops empty sections instead of rendering a heading with no links', () => {
    const finance = visibleFor('finance_officer');
    expect(finance.every((section) => section.items.length > 0)).toBe(true);
    expect(finance.map((section) => section.label)).not.toContain('Directory');
  });
});
