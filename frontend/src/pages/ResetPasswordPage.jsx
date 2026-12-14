import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { api } from '../services/api';
import { Field, TextInput } from '../components/Form';
import { Notice } from '../components/Feedback';

const MIN_PASSWORD_LENGTH = 12;

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const passwordRef = useRef(null);

  const unusable = !token || invalid;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Set a new password · Mystery Shopper';
    passwordRef.current?.focus();
    return () => {
      document.title = previousTitle;
    };
  }, []);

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
      await api.confirmPasswordReset({ token, newPassword: password });
      navigate('/login', { replace: true, state: { passwordReset: true } });
    } catch (resetError) {
      if (resetError?.status === 400) setInvalid(true);
      else if (resetError?.status === 422) setError(resetError.message);
      else setError('The password could not be changed. Check the API and try again.');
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
            Setting a new password signs you out everywhere else. Nobody — including the administrator who issued
            the link — ever sees the password you choose.
          </p>
        </div>
        <p className="auth-rail-foot">Internal system. Access is limited to agency employees.</p>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <header className="auth-head">
            <h1 className="auth-title">Set a new password</h1>
            <p className="auth-sub">Choose a new password for your account.</p>
          </header>

          {unusable ? (
            <>
              <Notice tone="warning" title="This link cannot be used">
                It may have expired or already been used. Ask your administrator for a new link.
              </Notice>
              <p className="auth-help">
                <Link to="/login">Return to sign in</Link>
              </p>
            </>
          ) : null}

          {error ? <Notice tone="critical">{error}</Notice> : null}

          {!unusable ? (
            <form className="auth-form" onSubmit={onSubmit} noValidate>
              <Field
                label="New password"
                htmlFor="reset-password"
                error={fieldErrors.password}
                hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
                required
              >
                <div className="password-field">
                  <TextInput
                    id="reset-password"
                    ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    name="newPassword"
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
                label="Confirm new password"
                htmlFor="reset-password-confirm"
                error={fieldErrors.confirmPassword}
                required
              >
                <TextInput
                  id="reset-password-confirm"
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
                  'Saving…'
                ) : (
                  <>
                    <KeyRound size={15} aria-hidden="true" />
                    Set password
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
