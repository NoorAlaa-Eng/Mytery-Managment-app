/**
 * Audit trail writer.
 *
 * audit_logs is append-only from the application: this module only ever inserts.
 * Nothing in the codebase updates or deletes audit rows, and no endpoint exposes them
 * for modification.
 *
 * Secrets are never recorded: password hashes, session tokens, CSRF tokens and
 * activation/reset tokens must not be passed to `record`.
 */

const prisma = require('../config/prisma');
const { injectedAuditFailure } = require('../utils/test-faults');

const ACTION_MAX = 60;
const RESOURCE_MAX = 60;
const RESOURCE_ID_MAX = 64;
const REASON_MAX = 500;
const IP_MAX = 45;
const USER_AGENT_MAX = 255;

const OUTCOMES = new Set(['success', 'failure', 'denied']);

function clip(value, max) {
  if (value === undefined || value === null) return null;
  const text = String(value);
  if (!text) return null;
  return text.length > max ? text.slice(0, max) : text;
}

/**
 * Validates an audit event and maps it to the audit_logs row shape.
 * Throws for malformed events and for emergency events without a reason, so a caller
 * inside a transaction fails closed instead of writing an inaccurate row.
 */
function buildAuditData({
  actorAccountId = null,
  actorRole = null,
  action,
  resource,
  resourceId = null,
  outcome,
  isEmergency = false,
  reason = null,
  ipAddress = null,
  userAgent = null,
}) {
  if (!action || !resource || !OUTCOMES.has(outcome)) {
    throw new Error(`invalid audit event: action=${action} resource=${resource} outcome=${outcome}`);
  }

  const emergency = Boolean(isEmergency);
  const trimmedReason = clip(reason, REASON_MAX);

  if (emergency && !trimmedReason) {
    throw new Error(`emergency audit event without a reason: ${resource}.${action}`);
  }

  return {
    actor_account_id: actorAccountId ?? null,
    actor_role: clip(actorRole, 20),
    action: clip(action, ACTION_MAX),
    resource: clip(resource, RESOURCE_MAX),
    resource_id: clip(resourceId, RESOURCE_ID_MAX),
    outcome,
    is_emergency: emergency,
    reason: trimmedReason,
    ip_address: clip(ipAddress, IP_MAX),
    user_agent: clip(userAgent, USER_AGENT_MAX),
  };
}

/**
 * Best-effort writer for events that are not part of a sensitive business transaction
 * (authentication flows, ordinary CRUD, permission denials).
 * Never throws: a failed write is reported on the server console and the caller
 * continues with its own response.
 *
 * @returns {Promise<boolean>} true when the row was written.
 */
async function record(event) {
  let data;
  try {
    data = buildAuditData(event);
  } catch (error) {
    console.error(`[audit] rejected event: ${error.message}`);
    return false;
  }

  try {
    injectedAuditFailure(event.resource);
    await prisma.audit_logs.create({ data });
    return true;
  } catch (error) {
    console.error(`[audit] failed to record ${event.resource}.${event.action} (${event.outcome}): ${error.message}`);
    return false;
  }
}

/**
 * Transactional writer for sensitive operations.
 *
 * Runs on the caller's transaction client and **throws** on any failure, so the caller's
 * transaction rolls back and the operation fails: a payment, review decision or account
 * change can never commit without its audit record. Never call this with the global
 * Prisma client — the row must be part of the same transaction as the business change.
 */
async function recordInTransaction(tx, event) {
  const data = buildAuditData(event);
  injectedAuditFailure(event.resource);
  return tx.audit_logs.create({ data });
}

/**
 * Actor context for audit rows, taken from the authenticated session — never from
 * request input — together with the break-glass marker set by `requirePermission`.
 */
function contextFromRequest(req) {
  const auth = req.auth ?? {};
  const account = auth.account ?? null;
  const employee = auth.employee ?? null;
  const authz = req.authz ?? {};

  return {
    actorAccountId: account ? account.account_id : null,
    actorRole: employee ? employee.role : null,
    isEmergency: Boolean(authz.isEmergency),
    reason: authz.reason ?? null,
    ipAddress: req.ip ?? null,
    userAgent: req.get ? req.get('user-agent') ?? null : null,
  };
}

/**
 * Records an event for the caller of the current request (best-effort; see `record`).
 */
async function recordForRequest(req, event) {
  return record({ ...contextFromRequest(req), ...event });
}

module.exports = {
  record,
  recordInTransaction,
  contextFromRequest,
  recordForRequest,
  buildAuditData,
  OUTCOMES,
};
