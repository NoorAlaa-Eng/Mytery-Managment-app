import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, resetUnauthorizedNotification, setUnauthorizedHandler } from '../services/api';

/**
 * Central authentication state for the application.
 *
 * States:
 *   initializing        the first GET /auth/me is in flight
 *   authenticated       a live session; employee, role and permissions are available
 *   unauthenticated     no session (401) or after logout
 *   unavailable         the API could not be reached (5xx / network); NOT an expiry
 *
 * Permissions come from /api/auth/me and are never derived from the role name.
 * No password, session token or CSRF token is written to localStorage/sessionStorage.
 */

const AuthContext = createContext(null);

// One shared /auth/me request per app lifetime: React StrictMode double-mounting and any
// number of consumers cannot trigger duplicate bootstrap calls. `refresh()` re-arms it.
let sessionRequest = null;

function fetchSession() {
  if (!sessionRequest) {
    sessionRequest = api.me().catch((error) => {
      sessionRequest = null;
      throw error;
    });
  }
  return sessionRequest;
}

const EMPTY_STATE = {
  status: 'initializing',
  employee: null,
  applicationRole: null,
  permissions: new Set(),
  emergencyPermissions: new Set(),
  account: null,
  session: null,
  sessionExpired: false,
  signedOut: false,
  error: null,
};

function stateFromSession(data) {
  return {
    status: 'authenticated',
    employee: data.employee ?? null,
    applicationRole: data.employee?.applicationRole ?? null,
    permissions: new Set(data.permissions ?? []),
    emergencyPermissions: new Set(data.emergencyPermissions ?? []),
    account: data.account ?? null,
    session: data.session ?? null,
    sessionExpired: false,
    signedOut: false,
    error: null,
  };
}

export function AuthProvider({ children }) {
  const [state, setState] = useState(EMPTY_STATE);
  const mounted = useRef(true);

  const applyAnonymous = useCallback(({ expired = false, signedOut = false } = {}) => {
    sessionRequest = null;
    if (!mounted.current) return;
    setState({ ...EMPTY_STATE, status: 'unauthenticated', sessionExpired: expired, signedOut });
  }, []);

  // A 401 from any authenticated request means the session ended (expiry, revocation or a
  // disabled account). It is announced once; the module dedupes repeated 401 responses.
  useEffect(() => {
    setUnauthorizedHandler(() => applyAnonymous({ expired: true }));
    return () => setUnauthorizedHandler(null);
  }, [applyAnonymous]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setState((previous) => ({ ...previous, status: 'initializing', error: null }));
    try {
      const data = await fetchSession();
      resetUnauthorizedNotification();
      if (!mounted.current) return;
      setState(stateFromSession(data));
    } catch (error) {
      if (!mounted.current) return;
      sessionRequest = null;
      if (error?.status === 401) {
        setState({ ...EMPTY_STATE, status: 'unauthenticated' });
        return;
      }
      setState({ ...EMPTY_STATE, status: 'unavailable', error });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const login = useCallback(
    async (credentials) => {
      await api.login(credentials);
      sessionRequest = null;
      resetUnauthorizedNotification();
      const data = await api.me();
      const next = stateFromSession(data);
      if (mounted.current) setState(next);
      return next;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch (error) {
      // A rejected logout (e.g. already-expired session) still clears local state.
      if (error?.status !== 401) throw error;
    } finally {
      // `signedOut` tells the router this was a deliberate sign-out, so the login screen
      // must not offer to restore the previous user's last route.
      applyAnonymous({ signedOut: true });
    }
  }, [applyAnonymous]);

  const refresh = useCallback(async () => {
    sessionRequest = null;
    await load();
  }, [load]);

  const hasPermission = useCallback(
    (permission) => Boolean(permission) && state.permissions.has(permission),
    [state.permissions]
  );

  const canUseEmergency = useCallback(
    (permission) => Boolean(permission) && state.emergencyPermissions.has(permission),
    [state.emergencyPermissions]
  );

  const value = useMemo(
    () => ({
      ...state,
      isAuthenticated: state.status === 'authenticated',
      isAdmin: state.applicationRole === 'administrator',
      hasPermission,
      canUseEmergency,
      login,
      logout,
      refresh,
    }),
    [state, hasPermission, canUseEmergency, login, logout, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}

// Test helper: forget the cached /auth/me request between test cases.
export function __resetSessionCache() {
  sessionRequest = null;
}
