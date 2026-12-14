import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import EmployeesPage from './EmployeesPage';
import { AuthProvider } from '../auth/AuthContext';
import { errorBody, mockFetch, sessionPayload, successBody } from '../test/harness';

const EMPLOYEES = [
  {
    employeeId: 1,
    fullName: 'Mohamed Ismail',
    email: 'mohamed.ismail@demo-agency.test',
    phone: null,
    role: 'admin',
    status: 'active',
    reviewCount: 0,
    account: { accountId: 234, status: 'active', lastLoginAt: null },
  },
  {
    employeeId: 3,
    fullName: 'Ahmed Walid',
    email: 'ahmed.walid@demo-agency.test',
    phone: null,
    role: 'reviewer',
    status: 'active',
    reviewCount: 4,
    account: null,
  },
];

function renderPage({ session = sessionPayload('administrator'), onCreate, onLink, onAccount } = {}) {
  const calls = mockFetch({
    'GET /auth/me': { body: successBody(session) },
    'GET /employees': { body: successBody(EMPLOYEES), meta: { total: EMPLOYEES.length } },
    'POST /employees': onCreate ?? {
      status: 201,
      body: successBody({
        employeeId: 9,
        fullName: 'New Person',
        email: 'new.person@demo-agency.test',
        phone: null,
        role: 'reviewer',
        status: 'active',
        account: { accountId: 300, status: 'invited', lastLoginAt: null },
        invitation: {
          purpose: 'activation',
          expiresAt: '2026-12-12T20:00:00.000Z',
          link: 'http://localhost:5173/activate?token=invite-token-value',
        },
      }),
    },
    'POST /employees/1/account-link': onLink ?? {
      body: successBody({
        accountId: 234,
        employeeId: 1,
        purpose: 'reset',
        expiresAt: '2026-12-12T20:00:00.000Z',
        link: 'http://localhost:5173/reset-password?token=reset-token-value',
      }),
    },
    'PATCH /employees/1/account': onAccount ?? { body: successBody({ accountId: 234, status: 'disabled' }) },
    'PATCH /employees/*': { body: successBody({ ...EMPLOYEES[1], role: 'finance' }) },
  });

  render(
    <MemoryRouter>
      <AuthProvider>
        <EmployeesPage />
      </AuthProvider>
    </MemoryRouter>
  );

  return calls;
}

describe('EmployeesPage', () => {
  it('shows the account state next to each role', async () => {
    renderPage();

    expect(await screen.findByText('Mohamed Ismail')).toBeInTheDocument();
    expect(screen.getByText('Can sign in')).toBeInTheDocument();
    expect(screen.getByText('No account')).toBeInTheDocument();
  });

  it('hides management controls from a role without employees.manage', async () => {
    renderPage({ session: sessionPayload('operations_manager') });

    expect(await screen.findByText('Mohamed Ismail')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new employee/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it('creates an employee and shows the single-use activation link', async () => {
    const calls = renderPage();
    await screen.findByText('Mohamed Ismail');

    await userEvent.click(screen.getByRole('button', { name: /new employee/i }));
    await userEvent.type(screen.getByLabelText(/full name/i), 'New Person');
    await userEvent.type(screen.getByLabelText(/work email/i), 'new.person@demo-agency.test');
    await userEvent.selectOptions(screen.getByLabelText(/^role/i), 'reviewer');
    await userEvent.click(screen.getByRole('button', { name: /create employee/i }));

    expect(await screen.findByText(/single-use link for new person/i)).toBeInTheDocument();
    expect(screen.getByText('http://localhost:5173/activate?token=invite-token-value')).toBeInTheDocument();

    const posted = calls.find((call) => call.method === 'POST' && call.path === '/employees');
    expect(JSON.parse(posted.options.body)).toMatchObject({
      fullName: 'New Person',
      email: 'new.person@demo-agency.test',
      role: 'reviewer',
      invite: true,
    });
  });

  it('reports a duplicate email without losing the form', async () => {
    renderPage({
      onCreate: { status: 409, body: errorBody('DUPLICATE_EMPLOYEE_EMAIL', 'Another employee already uses this email address.') },
    });
    await screen.findByText('Mohamed Ismail');

    await userEvent.click(screen.getByRole('button', { name: /new employee/i }));
    await userEvent.type(screen.getByLabelText(/full name/i), 'Duplicate Person');
    await userEvent.type(screen.getByLabelText(/work email/i), 'ahmed.walid@demo-agency.test');
    await userEvent.click(screen.getByRole('button', { name: /create employee/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Another employee already uses this email address.');
    expect(screen.getByLabelText(/work email/i)).toHaveValue('ahmed.walid@demo-agency.test');
  });

  it('offers a reset link for an activated account', async () => {
    const calls = renderPage();
    await screen.findByText('Mohamed Ismail');

    await userEvent.click(screen.getByRole('button', { name: /reset link/i }));

    expect(await screen.findByText('http://localhost:5173/reset-password?token=reset-token-value')).toBeInTheDocument();
    expect(calls.some((call) => call.path === '/employees/1/account-link')).toBe(true);
  });

  it('disables sign-in from the row action', async () => {
    const calls = renderPage();
    await screen.findByText('Mohamed Ismail');

    await userEvent.click(screen.getByRole('button', { name: /disable sign-in/i }));

    await waitFor(() => {
      const patched = calls.find((call) => call.method === 'PATCH' && call.path === '/employees/1/account');
      expect(JSON.parse(patched.options.body)).toEqual({ status: 'disabled' });
    });
    expect(await screen.findByText(/sign-in disabled for mohamed ismail/i)).toBeInTheDocument();
  });

  it('shows the row action error instead of pretending it worked', async () => {
    renderPage({
      onAccount: { status: 409, body: errorBody('CANNOT_DISABLE_SELF', 'You cannot disable your own account.') },
    });
    await screen.findByText('Mohamed Ismail');

    await userEvent.click(screen.getByRole('button', { name: /disable sign-in/i }));

    expect(await screen.findByText('You cannot disable your own account.')).toBeInTheDocument();
  });

  it('pre-fills the edit form and saves a role change', async () => {
    const calls = renderPage();
    await screen.findByText('Ahmed Walid');

    const row = screen.getByText('Ahmed Walid').closest('tr');
    await userEvent.click(within(row).getByRole('button', { name: /^edit$/i }));

    expect(screen.getByLabelText(/work email/i)).toHaveValue('ahmed.walid@demo-agency.test');
    await userEvent.selectOptions(screen.getByLabelText(/^role/i), 'finance');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      const patched = calls.find((call) => call.method === 'PATCH' && call.path === '/employees/3');
      expect(JSON.parse(patched.options.body)).toMatchObject({ role: 'finance' });
    });
  });
});
