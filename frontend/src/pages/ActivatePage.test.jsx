import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import ActivatePage from './ActivatePage';
import { AuthProvider } from '../auth/AuthContext';
import { errorBody, mockFetch, successBody } from '../test/harness';

const TOKEN = 'activation-token-for-qa-only';

function renderActivate({ status, activate } = {}) {
  const calls = mockFetch({
    'GET /auth/me': { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
    [`GET /auth/activation/${TOKEN}`]: status ?? {
      body: successBody({ valid: true, employeeEmail: 'qa.admin@demo-agency.test' }),
    },
    'POST /auth/activate': activate ?? { body: successBody({ activated: true, email: 'qa.admin@demo-agency.test' }) },
  });

  render(
    <MemoryRouter initialEntries={[`/activate?token=${TOKEN}`]}>
      <AuthProvider>
        <Routes>
          <Route path="/activate" element={<ActivatePage />} />
          <Route path="/login" element={<p>Sign-in screen</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

  return calls;
}

describe('ActivatePage', () => {
  it('verifies the token and shows the invited email before accepting a password', async () => {
    renderActivate();

    expect(await screen.findByText(/Setting the password for qa\.admin@demo-agency\.test/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
  });

  it('explains an unusable link without revealing why', async () => {
    renderActivate({ status: { status: 400, body: errorBody('ACTIVATION_INVALID', 'This link is not valid.') } });

    expect(await screen.findByText('This link cannot be used')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^password/i)).not.toBeInTheDocument();
  });

  it('refuses a short password before calling the API', async () => {
    const calls = renderActivate();
    await screen.findByLabelText(/^password/i);

    await userEvent.type(screen.getByLabelText(/^password/i), 'short');
    await userEvent.click(screen.getByRole('button', { name: /activate account/i }));

    expect(await screen.findByText('Use at least 12 characters.')).toBeInTheDocument();
    expect(calls.some((call) => call.path === '/auth/activate')).toBe(false);
  });

  it('requires the confirmation to match', async () => {
    const calls = renderActivate();
    await screen.findByLabelText(/^password/i);

    await userEvent.type(screen.getByLabelText(/^password/i), 'CorrectHorseBattery');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'CorrectHorseBatterz');
    await userEvent.click(screen.getByRole('button', { name: /activate account/i }));

    expect(await screen.findByText('The two passwords do not match.')).toBeInTheDocument();
    expect(calls.some((call) => call.path === '/auth/activate')).toBe(false);
  });

  it('activates the account and continues to sign in', async () => {
    const calls = renderActivate();
    await screen.findByLabelText(/^password/i);

    await userEvent.type(screen.getByLabelText(/^password/i), 'CorrectHorseBattery');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'CorrectHorseBattery');
    await userEvent.click(screen.getByRole('button', { name: /activate account/i }));

    expect(await screen.findByText('Sign-in screen')).toBeInTheDocument();
    const posted = calls.find((call) => call.path === '/auth/activate');
    expect(posted).toBeTruthy();
    expect(JSON.parse(posted.options.body)).toEqual({ token: TOKEN, password: 'CorrectHorseBattery' });
  });

  it('treats a token rejected at submission as unusable', async () => {
    renderActivate({
      activate: { status: 400, body: errorBody('ACTIVATION_INVALID', 'This link is not valid.') },
    });
    await screen.findByLabelText(/^password/i);

    await userEvent.type(screen.getByLabelText(/^password/i), 'CorrectHorseBattery');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'CorrectHorseBattery');
    await userEvent.click(screen.getByRole('button', { name: /activate account/i }));

    await waitFor(() => expect(screen.getByText('This link cannot be used')).toBeInTheDocument());
  });
});
