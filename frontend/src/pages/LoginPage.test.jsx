import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import LoginPage from './LoginPage';
import { AuthProvider } from '../auth/AuthContext';
import { errorBody, mockFetch, sessionPayload, successBody } from '../test/harness';

function renderLogin({ login } = {}) {
  mockFetch({
    'GET /auth/me': { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
    'POST /auth/login': login ?? { body: successBody({ employee: { employeeId: 1 }, csrfToken: 'csrf' }) },
  });

  return render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>Operations overview</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

async function submitCredentials({ email = 'qa@demo-agency.test', password = 'Phase3Fixture!2026' } = {}) {
  await waitFor(() => expect(screen.getByLabelText(/work email/i)).toBeEnabled());
  await userEvent.type(screen.getByLabelText(/work email/i), email);
  await userEvent.type(screen.getByLabelText(/^password/i), password);
  await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
}

describe('LoginPage', () => {
  it('renders the branded sign-in surface with accessible fields', async () => {
    renderLogin();

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText('Mystery Shopper')).toBeInTheDocument();
    expect(screen.getByLabelText(/work email/i)).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: /show password/i })).toBeInTheDocument();
  });

  it('validates the fields before calling the API', async () => {
    renderLogin();
    await waitFor(() => expect(screen.getByLabelText(/work email/i)).toBeEnabled());

    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Enter your work email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
  });

  it('shows a generic message for invalid credentials', async () => {
    renderLogin({ login: { status: 401, body: errorBody('INVALID_CREDENTIALS', 'Invalid email or password.') } });

    await submitCredentials();

    expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
  });

  it('explains rate limiting and service failures differently', async () => {
    renderLogin({ login: { status: 429, body: errorBody('TOO_MANY_ATTEMPTS', 'Too many attempts.') } });
    await submitCredentials();
    expect(await screen.findByText(/Too many attempts/i)).toBeInTheDocument();
  });

  it('reports a service error without pretending the session ended', async () => {
    renderLogin({ login: { status: 500, body: errorBody('INTERNAL_SERVER_ERROR', 'An unexpected error occurred.') } });

    await submitCredentials();

    expect(await screen.findByText(/could not complete the sign-in/i)).toBeInTheDocument();
  });

  it('toggles password visibility', async () => {
    renderLogin();
    await waitFor(() => expect(screen.getByLabelText(/^password/i)).toBeEnabled());

    await userEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('type', 'text');

    await userEvent.click(screen.getByRole('button', { name: /hide password/i }));
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('type', 'password');
  });

  it('signs in and continues to the application', async () => {
    document.title = 'Mystery Shopper — Agency Operations';
    let meCalls = 0;
    mockFetch({
      'GET /auth/me': () => {
        meCalls += 1;
        return meCalls === 1
          ? { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') }
          : { body: successBody(sessionPayload('quality_reviewer')) };
      },
      'POST /auth/login': { body: successBody({ employee: { employeeId: 1 }, csrfToken: 'csrf' }) },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<p>Operations overview</p>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await submitCredentials();

    expect(await screen.findByText('Operations overview')).toBeInTheDocument();
    expect(document.title).toBe('Mystery Shopper — Agency Operations');
  });

  it('explains an expired session on arrival', async () => {
    mockFetch({
      'GET /auth/me': { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
    });

    render(
      <MemoryRouter initialEntries={['/login?expired=1']}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Your session ended')).toBeInTheDocument();
  });
});
