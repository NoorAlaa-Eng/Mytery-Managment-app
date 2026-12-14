/**
 * Test-only fault injection.
 *
 * Every helper here is inert unless NODE_ENV is exactly "test" *and* the matching
 * environment variable is set, so development and production behaviour is unaffected.
 * As a second guard, src/config/env.js refuses to start a production server when the
 * fault variables are present at all.
 */

function isTestMode() {
  // Never allow injection in production, even if NODE_ENV were misconfigured elsewhere.
  if (process.env.NODE_ENV === 'production') return false;
  return process.env.NODE_ENV === 'test';
}

function injectedFailure(point) {
  if (!isTestMode()) return;
  if (process.env.AUTH_TEST_FAILURE_POINT !== point) return;
  throw new Error(`injected test failure: ${point}`);
}

function injectedAuditFailure(resource) {
  if (!isTestMode()) return;
  if (process.env.AUTH_TEST_FAILURE_POINT !== 'audit_insert') return;
  const target = process.env.AUTH_TEST_FAILURE_RESOURCE;
  if (target && target !== resource) return;
  throw new Error(`injected test failure: audit insert for ${resource}`);
}

module.exports = { injectedFailure, injectedAuditFailure };
