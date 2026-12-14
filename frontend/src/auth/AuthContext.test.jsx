import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import { errorBody, mockFetch, sessionPayload, successBody } from '../test/harness';

function Probe() {
  const auth = useAuth();
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      <p data-testid="role">{auth.applicationRole ?? 'none'}</p>
      <p data-testid="brands-read">{String(auth.hasPermission('brands.read'))}</p>
      <p data-testid="decide">{String(auth.hasPermission('reviews.decide'))}</p>
      <p data-testid="emergency">{String(auth.canUseEmergency('payments.record'))}</p>
      <p data-testid="signed-out">{String(auth.signedOut)}</p>
      <button type="button" onClick={() => auth.login({ email: 'qa@example.test', password: 'secret' })}>
        login
      </button>
      <button type="button" onClick={() => auth.logout()}>
        logout
      </button>
      <button type="button" onClick={() => auth.refresh()}>
        refresh
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AuthProvider', () => {
  it('restores an existing session and exposes the effective permissions', async () => {
    mockFetch({
      'GET /auth/me': { body: successBody(sessionPayload('quality_reviewer')) },
    });

    renderProvider();

    expect(screen.getByTestId('status')).toHaveTextContent('initializing');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    expect(screen.getByTestId('role')).toHaveTextContent('quality_reviewer');
    expect(screen.getByTestId('brands-read')).toHaveTextContent('false');
    expect(screen.getByTestId('decide')).toHaveTextContent('true');
    expect(screen.getByTestId('emergency')).toHaveTextContent('false');
  });

  it('bootstraps with exactly one /auth/me call even in StrictMode', async () => {
    const calls = mockFetch({
      'GET /auth/me': { body: successBody(sessionPayload('administrator')) },
    });

    render(
      <StrictMode>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </StrictMode>
    );

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    expect(calls.filter((call) => call.path === '/auth/me')).toHaveLength(1);
  });

  it('treats 401 as an anonymous visitor, not as an error', async () => {
    mockFetch({
      'GET /auth/me': { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
    });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
  });

  it('reports a service outage separately from an expired session', async () => {
    mockFetch({
      'GET /auth/me': { status: 503, body: errorBody('SERVICE_UNAVAILABLE', 'Database unreachable') },
    });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unavailable'));
  });

  it('signs in and loads the permission set from /auth/me', async () => {
    let meCalls = 0;
    mockFetch({
      'GET /auth/me': () => {
        meCalls += 1;
        return meCalls === 1
          ? { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') }
          : { body: successBody(sessionPayload('finance_officer')) };
      },
      'POST /auth/login': { body: successBody({ employee: { employeeId: 1, role: 'finance' }, csrfToken: 'x' }) },
    });

    renderProvider();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));

    await userEvent.click(screen.getByRole('button', { name: 'login' }));

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    expect(screen.getByTestId('role')).toHaveTextContent('finance_officer');
    expect(screen.getByTestId('decide')).toHaveTextContent('false');
  });

  it('clears the session on logout', async () => {
    mockFetch({
      'GET /auth/me': { body: successBody(sessionPayload('campaign_manager')) },
      'POST /auth/logout': { status: 204, body: null },
    });

    renderProvider();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));

    await userEvent.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    expect(screen.getByTestId('role')).toHaveTextContent('none');
    expect(screen.getByTestId('signed-out')).toHaveTextContent('true');
  });

  it('signs out when a background request reports 401', async () => {
    mockFetch({
      'GET /auth/me': { body: successBody(sessionPayload('operations_manager')) },
    });

    renderProvider();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));

    // Simulate any authenticated call hitting an expired session.
    const { api } = await import('../services/api');
    globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => errorBody('UNAUTHENTICATED', 'Authentication required.') });
    await expect(api.getDashboardSummary()).rejects.toMatchObject({ status: 401 });

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    // A lost session is not a deliberate sign-out, so the attempted route is still restorable.
    expect(screen.getByTestId('signed-out')).toHaveTextContent('false');
  });
});
