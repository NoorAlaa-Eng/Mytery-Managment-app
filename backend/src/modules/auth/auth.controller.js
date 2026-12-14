const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const AppError = require('../../utils/app-error');
const { parse } = require('../../utils/validation');
const { setSessionCookies, clearSessionCookies } = require('../../utils/cookies');
const sessionService = require('../../services/session.service');
const authService = require('../../services/auth.service');
const auditService = require('../../services/audit.service');
const permissions = require('../../authz/permissions');
const { APP_BASE_URL, isProduction, LOGIN_RATE_WINDOW_MINUTES, LOGIN_RATE_MAX_ATTEMPTS, LOGIN_FAILURE_MIN_MS, SESSION_ABSOLUTE_DAYS } = require('../../config/env');
const {
  activateSchema,
  loginSchema,
  changePasswordSchema,
  resetRequestSchema,
  resetConfirmSchema,
  tokenParamSchema,
  sessionParamSchema,
} = require('./auth.validation');

function mapEmployee(employee) {
  return {
    employeeId: employee.employee_id,
    fullName: employee.full_name,
    email: employee.email,
    role: employee.role,
    applicationRole: permissions.applicationRole(employee.role),
  };
}

// Adds no delay once the work already took longer; used so responses that must be
// indistinguishable also take a comparable amount of time.
function padToMinimumDuration(startedAt, minimumMs) {
  const remaining = minimumMs - (Date.now() - startedAt);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, remaining));
}

const activationStatus = asyncHandler(async (req, res) => {
  const { token } = parse(tokenParamSchema, req.params);
  return success(res, await authService.getActivationStatus(token));
});

const activate = asyncHandler(async (req, res) => {
  const payload = parse(activateSchema, req.body);
  // The service writes the audit row inside the same transaction as the account change.
  const result = await authService.activateAccount(
    payload.token,
    payload.password,
    auditService.contextFromRequest(req)
  );
  return success(res, { activated: true, email: result.employeeEmail });
});

const login = asyncHandler(async (req, res) => {
  const startedAt = Date.now();
  const payload = parse(loginSchema, req.body);
  const result = await authService.authenticate(payload.email, payload.password, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  if (!result.ok) {
    // Recorded whether or not the email exists, so the audit trail itself never
    // depends on account existence.
    await auditService.recordForRequest(req, {
      actorAccountId: result.accountId,
      actorRole: result.role,
      resource: 'auth',
      action: 'login',
      outcome: 'failure',
    });
    // One response shape for every rejection (unknown email, invited or disabled
    // account, locked account, wrong password). Returning 429 here for a locked
    // account would confirm that the email exists.
    await padToMinimumDuration(startedAt, LOGIN_FAILURE_MIN_MS);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  setSessionCookies(res, {
    token: result.session.token,
    csrfToken: result.session.csrfToken,
    maxAgeSeconds: sessionService.absoluteMaxAgeSeconds(),
  });

  await auditService.recordForRequest(req, {
    actorAccountId: result.account.account_id,
    actorRole: result.employee.role,
    resource: 'auth',
    action: 'login',
    outcome: 'success',
  });

  return success(res, {
    employee: mapEmployee(result.employee),
    csrfToken: result.session.csrfToken,
    expiresAt: result.session.expiresAt.toISOString(),
    sessionTtlDays: SESSION_ABSOLUTE_DAYS,
    rateLimit: { windowMinutes: LOGIN_RATE_WINDOW_MINUTES, maxAttempts: LOGIN_RATE_MAX_ATTEMPTS },
  });
});

const me = asyncHandler(async (req, res) =>
  success(res, {
    employee: mapEmployee(req.auth.employee),
    permissions: permissions.permissionsFor(req.auth.employee.role),
    emergencyPermissions: permissions.emergencyPermissionsFor(req.auth.employee.role),
    account: {
      accountId: req.auth.account.account_id,
      status: req.auth.account.status,
      lastLoginAt: req.auth.account.last_login_at ? req.auth.account.last_login_at.toISOString() : null,
    },
    session: {
      sessionId: Number(req.auth.session.session_id),
      expiresAt: req.auth.session.expires_at.toISOString(),
      lastUsedAt: req.auth.session.last_used_at.toISOString(),
    },
  })
);

const logout = asyncHandler(async (req, res) => {
  await sessionService.revokeSessionById(req.auth.session.session_id);
  await auditService.recordForRequest(req, {
    resource: 'auth',
    action: 'logout',
    resourceId: req.auth.session.session_id,
    outcome: 'success',
  });
  clearSessionCookies(res);
  res.status(204).end();
});

const logoutAll = asyncHandler(async (req, res) => {
  await sessionService.revokeAllForAccount(req.auth.account.account_id);
  await auditService.recordForRequest(req, {
    resource: 'auth',
    action: 'logout_all',
    resourceId: req.auth.account.account_id,
    outcome: 'success',
  });
  clearSessionCookies(res);
  res.status(204).end();
});

const changePassword = asyncHandler(async (req, res) => {
  const payload = parse(changePasswordSchema, req.body);
  await authService.changePassword({
    accountId: req.auth.account.account_id,
    currentSessionId: req.auth.session.session_id,
    currentPassword: payload.currentPassword,
    newPassword: payload.newPassword,
    // Actor context only; the service writes the audit row in its own transaction.
    audit: auditService.contextFromRequest(req),
  });
  return success(res, { changed: true });
});

const requestReset = asyncHandler(async (req, res) => {
  const startedAt = Date.now();
  const payload = parse(resetRequestSchema, req.body);
  const result = await authService.requestPasswordReset(payload.email);

  if (result) {
    // Token issuance is audited, but the token itself is never recorded.
    await auditService.recordForRequest(req, {
      actorAccountId: result.accountId,
      actorRole: result.role,
      resource: 'employee_accounts',
      action: 'password_reset_request',
      resourceId: result.accountId,
      outcome: 'success',
    });
  }

  if (result && !isProduction) {
    console.log(`[auth] Password reset link for ${result.employeeEmail} (expires ${result.expiresAt.toISOString()}):`);
    console.log(`[auth] ${APP_BASE_URL}/reset-password?token=${result.token}`);
  }

  // Issuing a token costs more than doing nothing; pad so the endpoint does not
  // reveal whether the email belongs to an active account.
  await padToMinimumDuration(startedAt, LOGIN_FAILURE_MIN_MS);
  res.status(202).json({ success: true, data: { accepted: true } });
});

const confirmReset = asyncHandler(async (req, res) => {
  const payload = parse(resetConfirmSchema, req.body);
  const result = await authService.confirmPasswordReset(
    payload.token,
    payload.newPassword,
    auditService.contextFromRequest(req)
  );
  return success(res, { reset: true, email: result.employeeEmail });
});

const listSessions = asyncHandler(async (req, res) => {
  const sessions = await sessionService.listActiveSessions(
    req.auth.account.account_id,
    req.auth.session.session_id
  );
  return success(
    res,
    sessions.map((session) => ({
      ...session,
      createdAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    }))
  );
});

const revokeSession = asyncHandler(async (req, res) => {
  const { sessionId } = parse(sessionParamSchema, req.params);
  if (String(sessionId) === String(req.auth.session.session_id)) {
    throw new AppError(409, 'SESSION_CURRENT', 'Use logout to end the current session.');
  }

  const target = await sessionService.listActiveSessions(req.auth.account.account_id, req.auth.session.session_id);
  const owned = target.some((session) => session.sessionId === sessionId);
  if (!owned) {
    throw new AppError(404, 'SESSION_NOT_FOUND', 'That session does not exist.');
  }

  await sessionService.revokeSessionById(sessionId);
  await auditService.recordForRequest(req, {
    resource: 'sessions',
    action: 'revoke',
    resourceId: sessionId,
    outcome: 'success',
  });
  return success(res, { revoked: true });
});

module.exports = {
  activationStatus,
  activate,
  login,
  me,
  logout,
  logoutAll,
  changePassword,
  requestReset,
  confirmReset,
  listSessions,
  revokeSession,
};
