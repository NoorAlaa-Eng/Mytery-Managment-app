import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../auth/AuthContext';
import { Field, TextInput } from '../components/Form';
import { Notice } from '../components/Feedback';

const MIN_PASSWORD_LENGTH = 12;

export default function ActivatePage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [checking, setChecking] = useState(Boolean(token));
  const [invalid, setInvalid] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const passwordRef = useRef(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Activate account · Mystery Shopper';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;
    api
      .activationStatus(token)
      .then((data) => {
        if (cancelled) return;
        setEmail(data?.employeeEmail ?? '');
        setInvalid(false);
        setUnavailable(false);
        setChecking(false);
        passwordRef.current?.focus();
      })
      .catch((statusError) => {
        if (cancelled) return;
        setChecking(false);
        if (statusError?.status === 400 || statusError?.status === 404) setInvalid(true);
        else setUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  // A missing token needs no request: the same message covers every unusable link.
  const unusable = !token || invalid;

  if (auth.status === 'authenticated') {
    return <Navigate to="/" replace />;
  }

  function validate() {
    const next = {};
    if (password.length < MIN_PASSWORD_LENGTH) {
      next.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (confirmPassword !== password) next.confirmPassword = 'The two passwords do not match.';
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
      await api.activate({ token, password });
      navigate('/login', { replace: true, state: { activated: true, email } });
    } catch (activationError) {
      if (activationError?.status === 400) setInvalid(true);
      else if (activationError?.status === 422) setError(activationError.message);
      else setError('The account could not be activated. Check the API and try again.');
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
            You set your own password here. Nobody else — including the administrator who issued the link — ever
            sees it.
          </p>
        </div>
        <p className="auth-rail-foot">Internal system. Access is limited to agency employees.</p>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <header className="auth-head">
            <h1 className="auth-title">Activate your account</h1>
            <p className="auth-sub">
              {email ? `Setting the password for ${email}.` : 'Choose the password you will sign in with.'}
            </p>
          </header>

          {checking ? <Notice tone="info">Checking your invitation…</Notice> : null}

          {unavailable ? (
            <Notice tone="critical" title="Service unavailable">
              The API could not be reached. Try again in a moment.
            </Notice>
          ) : null}

          {unusable ? (
            <>
              <Notice tone="warning" title="This link cannot be used">
                It may have expired, already been used, or the account may be disabled. Ask your administrator for a
                new invitation link.
              </Notice>
              <p className="auth-help">
                <Link to="/login">Return to sign in</Link>
              </p>
            </>
          ) : null}

          {error ? <Notice tone="critical">{error}</Notice> : null}

          {!checking && !unusable && !unavailable ? (
            <form className="auth-form" onSubmit={onSubmit} noValidate>
              <Field
                label="Password"
                htmlFor="activate-password"
                error={fieldErrors.password}
                hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
                required
              >
                <div className="password-field">
                  <TextInput
                    id="activate-password"
                    ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="new-password"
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

              <Field
                label="Confirm password"
                htmlFor="activate-password-confirm"
                error={fieldErrors.confirmPassword}
                required
              >
                <TextInput
                  id="activate-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  disabled={submitting}
                  required
                />
              </Field>

              <button type="submit" className="button button--primary auth-submit" disabled={submitting}>
                {submitting ? (
                  'Activating…'
                ) : (
                  <>
                    <ShieldCheck size={15} aria-hidden="true" />
                    Activate account
                  </>
                )}
              </button>
            </form>
          ) : null}
        </div>
      </main>
    </div>
  );
}
