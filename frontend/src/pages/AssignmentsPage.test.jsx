import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import AssignmentsPage from './AssignmentsPage';
import { AuthProvider } from '../auth/AuthContext';
import { mockFetch, sessionPayload, successBody } from '../test/harness';

const LIST_ROW = {
  assignmentId: 1,
  campaignId: 1,
  campaignName: 'Electronics Advisory',
  brandName: 'B.TECH',
  branchId: 1,
  branchName: 'Hassan El Maamoun',
  city: 'Cairo',
  shopperId: 1,
  shopperName: 'QA Shopper',
  assignedDate: '2026-12-01',
  deadline: '2026-12-20',
  feeAmount: 1200,
  status: 'in_progress',
  visitCount: 2,
  submittedVisitCount: 2,
  overdue: false,
  paidAmount: 0,
  outstandingBalance: 1200,
  reportApproved: true,
  completionEligible: false,
  completionBlockers: [{ visitId: 2, visitNumber: 2, reason: 'correction_required' }],
  eligibleForPayment: false,
};

const DETAIL = {
  ...LIST_ROW,
  shopperPhone: '+20 100 000 0021',
  pendingAmount: 0,
  availableToSchedule: 1200,
  visits: [],
  payments: [],
  finance: {},
};

function renderPage(detail = DETAIL) {
  const calls = mockFetch({
    'GET /auth/me': { body: successBody(sessionPayload('operations_manager')) },
    'GET /assignments': { body: successBody([LIST_ROW]), meta: { total: 1 } },
    'GET /campaigns': { body: successBody([]), meta: { total: 0 } },
    'GET /shoppers': { body: successBody([]), meta: { total: 0 } },
    'GET /assignments/1': { body: successBody(detail) },
    'PATCH /assignments/1': { body: successBody(detail) },
  });

  render(
    <MemoryRouter>
      <AuthProvider>
        <AssignmentsPage />
      </AuthProvider>
    </MemoryRouter>
  );

  return calls;
}

describe('AssignmentsPage completion gate', () => {
  it('blocks completion while a visit is not approved', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByText('QA Shopper'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Completion is blocked')).toBeInTheDocument();
    expect(within(dialog).getByText(/visit 2 \(correction required\)/i)).toBeInTheDocument();

    const statusSelect = within(dialog).getByLabelText('Move status to');
    const options = within(statusSelect).getAllByRole('option').map((option) => option.textContent);
    expect(options).not.toContain('completed');
    expect(options).toContain('cancelled');
  });

  it('offers completed once every visit is approved', async () => {
    const user = userEvent.setup();
    renderPage({ ...DETAIL, completionEligible: true, completionBlockers: [] });

    await user.click(await screen.findByText('QA Shopper'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByText('Completion is blocked')).not.toBeInTheDocument();
    const statusSelect = within(dialog).getByLabelText('Move status to');
    const options = within(statusSelect).getAllByRole('option').map((option) => option.textContent);
    expect(options).toContain('completed');
  });

  it('saves the edited fee, deadline and status together', async () => {
    const user = userEvent.setup();
    const calls = renderPage({ ...DETAIL, completionEligible: true, completionBlockers: [] });

    await user.click(await screen.findByText('QA Shopper'));
    const dialog = await screen.findByRole('dialog');

    const fee = within(dialog).getByLabelText(/fee amount/i);
    await user.clear(fee);
    await user.type(fee, '1100');
    await user.selectOptions(within(dialog).getByLabelText('Move status to'), 'completed');
    await user.click(within(dialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      const patch = calls.find((call) => call.method === 'PATCH' && call.path === '/assignments/1');
      expect(patch).toBeTruthy();
      expect(JSON.parse(patch.options.body)).toEqual({
        status: 'completed',
        deadline: '2026-12-20',
        feeAmount: 1100,
      });
    });
  });
});
