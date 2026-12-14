import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Field, TextInput } from '../components/Form';
import { Notice } from '../components/Feedback';

const MIN_PASSWORD_LENGTH = 1;

function safeReturnTo(candidate) {
  if (typeof candidate !== 'string') return null;
  // Only same-origin application paths are honoured.
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return null;
  if (candidate.startsWith('/login')) return null;
  return candidate;
}

export default function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState(location.state?.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const emailRef = useRef(null);

  const activated = location.state?.activated === true;
  const expired = new URLSearchParams(location.search).get('expired') === '1' || auth.sessionExpired;
  const returnTo = safeReturnTo(location.state?.from);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Sign in · Mystery Shopper';
    emailRef.current?.focus();
    return () => {
      document.title = previousTitle;
    };
  }, []);

  if (auth.status === 'authenticated') {
    return <Navigate to={returnTo ?? '/'} replace />;
  }

  function validate() {
    const next = {};
    if (!email.trim()) next.email = 'Enter your work email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.';
    if (password.length < MIN_PASSWORD_LENGTH) next.password = 'Enter your password.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      await auth.login({ email: email.trim(), password });
      navigate(returnTo ?? '/', { replace: true });
    } catch (loginError) {
      if (loginError?.status === 401) setError('Invalid email or password.');
      else if (loginError?.status === 429) setError('Too many attempts. Wait a few minutes and try again.');
      else if (loginError?.status === 403) setError('This action is not permitted from here.');
      else setError('The service could not complete the sign-in. Check the API and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <aside className="auth-rail">
        <div className="auth-rail-top">
          <span className="brand-mark brand-mark--rail" aria-hidden="true">M</span>
          <div>
            <p className="auth-brand-name">Mystery Shopper</p>
            <p className="auth-brand-sub">Agency operations</p>
          </div>
        </div>
        <div className="auth-rail-body">
          <p className="auth-rail-title">A trusted workspace for the people who run the fieldwork.</p>
          <p className="auth-rail-copy">
            Campaigns, shopper assignments, visit evidence, report reviews and the payment ledger — one record of
            truth, scoped by role.
          </p>
        </div>
        <p className="auth-rail-foot">Internal system. Access is limited to agency employees.</p>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <header className="auth-head">
            <h1 className="auth-title">Sign in</h1>
            <p className="auth-sub">Use the work email address your administrator registered.</p>
          </header>

          {activated ? (
            <Notice tone="positive" title="Account activated">
              Your password is set. Sign in to continue.
            </Notice>
          ) : null}

          {expired ? (
            <Notice tone="warning" title="Your session ended">
              Sign in again to continue. Unsaved changes were not kept.
            </Notice>
          ) : null}

          {auth.status === 'unavailable' ? (
            <Notice tone="critical" title="Service unavailable">
              The API could not be reached. Try again in a moment.
            </Notice>
          ) : null}

          {error ? <Notice tone="critical">{error}</Notice> : null}

          <form className="auth-form" onSubmit={onSubmit} noValidate>
            <Field label="Work email" htmlFor="login-email" error={fieldErrors.email} required>
              <TextInput
                id="login-email"
                ref={emailRef}
                type="email"
                name="email"
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                disabled={submitting}
                required
              />
            </Field>

            <Field label="Password" htmlFor="login-password" error={fieldErrors.password} required>
              <div className="password-field">
                <TextInput
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  disabled={submitting}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
            </Field>

            <button type="submit" className="button button--primary auth-submit" disabled={submitting}>
              {submitting ? (
                'Signing in…'
              ) : (
                <>
                  <LogIn size={15} aria-hidden="true" />
                  Sign in
                </>
              )}
            </button>
          </form>

          <p className="auth-help">
            Forgotten password or first sign-in? An administrator issues a single-use link from the server — email
            delivery is not enabled in this environment.
          </p>
        </div>
      </main>
    </div>
  );
}
