/**
 * Authorization middleware.
 *
 * Authentication is checked first (the business routers mount `requireAuth`, and this
 * middleware also refuses to run without it). The employee's role and status come from
 * the session row, which `session.service.validateSession` re-reads from the database on
 * every request: a role or status change takes effect immediately, and disabled or
 * inactive employees lose access with their next request.
 *
 * Request input can never grant a permission. Only the database role is consulted, so a
 * role supplied in a header, body or query parameter is ignored.
 */

const AppError = require('../utils/app-error');
const permissions = require('../authz/permissions');
const auditService = require('../services/audit.service');

const EMERGENCY_REASON_HEADER = 'x-emergency-reason';

function readEmergencyReason(req) {
  const header = req.get(EMERGENCY_REASON_HEADER);
  if (typeof header === 'string' && header.trim()) return header.trim().slice(0, 500);

  const body = req.body;
  if (body && typeof body === 'object' && typeof body.emergencyReason === 'string' && body.emergencyReason.trim()) {
    return body.emergencyReason.trim().slice(0, 500);
  }
  return null;
}

function resourceIdFrom(req) {
  const params = req.params ?? {};
  return params.id ?? params.campaignBranchId ?? null;
}

async function recordDenial(req, res, { resource, action, resourceId, reason = null }) {
  await auditService.recordForRequest(req, {
    resource,
    action,
    resourceId: resourceId !== undefined ? resourceId : resourceIdFrom(req),
    outcome: 'denied',
    reason,
  });
  res.locals.auditRecorded = true;
}

function requirePermission(resource, action) {
  const permission = `${resource}.${action}`;

  async function authorize(req, res, next) {
    try {
      if (!req.auth || !req.auth.employee || !req.auth.account) {
        return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required.'));
      }

      const role = req.auth.employee.role;

      // Unknown roles, unknown permissions and missing grants all fall through to 403.
      if (permissions.hasPermission(role, permission)) {
        req.authz = { permission, isEmergency: false, reason: null };
        return next();
      }

      if (permissions.canUseEmergency(role, permission)) {
        const emergencyReason = readEmergencyReason(req);
        if (!emergencyReason) {
          // A refused break-glass attempt is distinguishable from an ordinary denial:
          // it is recorded against the "emergency" resource with the attempted
          // permission as the target. The database CHECK forbids is_emergency without
          // a reason, so this row correctly carries is_emergency = false.
          await recordDenial(req, res, {
            resource: 'emergency',
            action: 'refused',
            resourceId: permission,
          });
          return next(
            new AppError(
              403,
              'EMERGENCY_REASON_REQUIRED',
              'This action requires an explicit emergency reason.'
            )
          );
        }
        req.authz = { permission, isEmergency: true, reason: emergencyReason };
        return next();
      }

      await recordDenial(req, res, { resource, action });
      return next(
        new AppError(403, 'FORBIDDEN', 'Your role is not permitted to perform this action.')
      );
    } catch (error) {
      return next(error);
    }
  }

  // Marks the handler so tests/audit-coverage.js can prove every business route is wired.
  authorize.permissionMiddleware = permission;
  return authorize;
}

module.exports = { requirePermission, EMERGENCY_REASON_HEADER };
