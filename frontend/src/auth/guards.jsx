import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import ForbiddenPage from '../pages/ForbiddenPage';

function BootScreen() {
  return (
    <div className="boot-screen" aria-busy="true" aria-label="Starting session">
      <div className="boot-card">
        <span className="brand-mark" aria-hidden="true">M</span>
        <div>
          <p className="boot-title">Mystery Shopper</p>
          <p className="boot-copy">Restoring your session…</p>
        </div>
      </div>
    </div>
  );
}

function ServiceUnavailable({ error, onRetry }) {
  return (
    <div className="boot-screen">
      <div className="boot-card boot-card--error" role="alert">
        <div>
          <p className="boot-title">The service is unavailable</p>
          <p className="boot-copy">
            {error?.message ? `${error.message}. ` : ''}The API on port 5000 could not be reached. Your session is not
            affected; try again in a moment.
          </p>
          <button type="button" className="button button--primary" onClick={onRetry}>
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}

/** Redirects anonymous visitors to the login screen, remembering where they were going. */
export function RequireAuth({ children }) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'initializing') return <BootScreen />;
  if (auth.status === 'unavailable') return <ServiceUnavailable error={auth.error} onRetry={auth.refresh} />;
  if (auth.status !== 'authenticated') {
    // After an explicit sign-out the next session starts at the dashboard; only an
    // interrupted session (expiry, revocation) remembers the attempted route.
    const state = auth.signedOut ? undefined : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }
  return children;
}

/** Renders a 403 state when the session lacks the permission required by a route. */
export function RequirePermission({ permission, children }) {
  const { hasPermission } = useAuth();
  if (!permission || hasPermission(permission)) return children;
  return <ForbiddenPage permission={permission} />;
}
