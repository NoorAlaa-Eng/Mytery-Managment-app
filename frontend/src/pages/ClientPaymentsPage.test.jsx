import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import ClientPaymentsPage from './ClientPaymentsPage';
import { AuthProvider } from '../auth/AuthContext';
import { mockFetch, sessionPayload, successBody } from '../test/harness';

const RECEIPT = {
  clientPaymentId: 7,
  brandId: 1,
  brandName: 'B.TECH',
  paymentDate: '2026-12-08',
  amount: 300,
  allocatedTotal: 300,
  paymentMethod: 'bank_transfer',
  transactionReference: 'TRX-CLIENT-2001',
  allocations: [{ allocationId: 1, invoiceId: 11, invoiceNumber: 'INV-2026-0001', allocatedAmount: 300 }],
};

const OPEN_INVOICE = {
  invoiceId: 11,
  invoiceNumber: 'INV-2026-0001',
  dueDate: '2027-01-01',
  outstandingAmount: 400,
};

function renderPage() {
  const calls = mockFetch({
    'GET /auth/me': { body: successBody(sessionPayload('administrator')) },
    'GET /client-payments/open-invoices': { body: successBody([OPEN_INVOICE]) },
    'GET /client-payments': { body: successBody([RECEIPT]), meta: { total: 1 } },
    'GET /financials/clients': { body: successBody([{ brandId: 1, brandName: 'B.TECH' }]) },
    'POST /client-payments': { body: successBody({ clientPaymentId: 8 }) },
  });

  render(
    <MemoryRouter>
      <AuthProvider>
        <ClientPaymentsPage />
      </AuthProvider>
    </MemoryRouter>
  );

  return calls;
}

async function openRecordDialog() {
  await userEvent.click(await screen.findByRole('button', { name: 'Record client payment' }));
  return screen.findByRole('dialog', { name: 'Record a client payment' });
}

describe('client payment recording', () => {
  it('keeps the submit disabled until the allocations match the amount received', async () => {
    renderPage();
    const dialog = await openRecordDialog();

    const submit = within(dialog).getByRole('button', { name: 'Record payment' });
    await userEvent.type(within(dialog).getByLabelText(/amount received/i), '400');
    expect(submit).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText('Allocate to INV-2026-0001'), '200');
    expect(submit).toBeDisabled();
    expect(within(dialog).getByText('Applied EGP 200.00 of EGP 400.00')).toBeInTheDocument();

    await userEvent.clear(within(dialog).getByLabelText('Allocate to INV-2026-0001'));
    await userEvent.type(within(dialog).getByLabelText('Allocate to INV-2026-0001'), '400');
    expect(submit).toBeEnabled();
  });

  it('asks the administrator for a break-glass reason before recording an applied receipt', async () => {
    const calls = renderPage();
    const dialog = await openRecordDialog();

    await userEvent.type(within(dialog).getByLabelText(/amount received/i), '400');
    await userEvent.type(within(dialog).getByLabelText('Allocate to INV-2026-0001'), '400');
    await userEvent.type(within(dialog).getByLabelText(/transaction reference/i), 'VERIFY-1');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    const reasonInput = await screen.findByLabelText(/^reason/i);
    await userEvent.type(reasonInput, 'Finance officer unavailable');
    await userEvent.click(document.querySelector('button[form="emergency-reason-form"]'));

    await waitFor(() => {
      const call = calls.find((entry) => entry.method === 'POST' && entry.path === '/client-payments');
      expect(call).toBeDefined();
      expect(call.options.headers['x-emergency-reason']).toBe('Finance officer unavailable');
      const body = JSON.parse(call.options.body);
      expect(body.amount).toBe(400);
      expect(body.allocations).toEqual([{ invoiceId: 11, amount: 400 }]);
    });

    expect(await screen.findByText('Client payment recorded as a break-glass action.')).toBeInTheDocument();
  });
});
