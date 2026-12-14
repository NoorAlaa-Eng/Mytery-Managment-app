const crypto = require('node:crypto');
const AppError = require('../utils/app-error');
const { CORS_ORIGIN } = require('../config/env');
const { parseCookies, CSRF_COOKIE } = require('../utils/cookies');
const sessionService = require('../services/session.service');
const auditService = require('../services/audit.service');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(value) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function originProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const source = req.get('origin') ?? req.get('referer');
  if (!source) return next();

  const origin = originOf(source);
  if (!origin || !CORS_ORIGIN.includes(origin)) {
    return next(new AppError(403, 'ORIGIN_NOT_ALLOWED', 'This origin is not allowed to perform this request.'));
  }
  return next();
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!req.auth) return next();

  const header = req.get('x-csrf-token');
  const cookie = parseCookies(req)[CSRF_COOKIE];

  const matches =
    header &&
    cookie &&
    safeEqual(header, cookie) &&
    sessionService.hashesMatch(sessionService.sha256(header), req.auth.session.csrf_token_hash);

  if (!matches) {
    // Recorded as a denial. Only the attempted method and path are stored: the header,
    // the cookie and the stored hashes are never written to the audit trail.
    const rejection = new AppError(403, 'CSRF_FAILED', 'The request could not be verified. Refresh and try again.');
    auditService
      .recordForRequest(req, {
        resource: 'csrf',
        action: 'rejected',
        resourceId: `${req.method} ${req.originalUrl ?? ''}`.trim(),
        outcome: 'denied',
      })
      .finally(() => next(rejection));
    return undefined;
  }
  return next();
}

module.exports = { originProtection, csrfProtection };
