/**
 * Mutation audit middleware.
 *
 * Wraps the response so a best-effort audit row is written *before* the response body is
 * sent and *after* the controller finished its database work. That ordering guarantees:
 *   * nothing is recorded as successful before the controller's writes completed,
 *   * a client that receives a response can rely on the audit row already existing
 *     (for routes that are not transactional — see `recordInTransaction`),
 *   * failures (validation, business rules, unexpected errors) are recorded as `failure`.
 *
 * Sensitive operations (payments, review decisions, account changes) write their audit
 * row inside the business transaction and set `res.locals.auditRecorded`; this middleware
 * then skips its own insert so one request still produces exactly one audit row. Denials
 * recorded by `requirePermission` use the same flag.
 */

const auditService = require('../services/audit.service');

function resolveResourceId(req, body, idKey) {
  const params = req.params ?? {};
  if (params.campaignBranchId != null) return params.campaignBranchId;
  if (params.id != null) return params.id;

  const data = body && typeof body === 'object' ? body.data : null;
  if (data && idKey && data[idKey] != null) return data[idKey];
  return null;
}

function auditMutation({ resource, action, idKey = null }) {
  function audit(req, res, next) {
    const originalJson = res.json.bind(res);
    let recorded = false;

    res.json = (body) => {
      if (recorded) return res;
      recorded = true;
      res.json = originalJson;

      const alreadyRecorded = Boolean(res.locals && res.locals.auditRecorded);
      if (alreadyRecorded) return originalJson(body);

      const outcome = res.statusCode < 400 ? 'success' : 'failure';
      const write = () => originalJson(body);

      auditService
        .recordForRequest(req, {
          resource,
          action,
          resourceId: resolveResourceId(req, body, idKey),
          outcome,
          isEmergency: Boolean(req.authz && req.authz.isEmergency),
          reason: req.authz ? req.authz.reason : null,
        })
        .then(write, write);

      return res;
    };

    return next();
  }

  // Marks the handler so tests/audit-coverage.js can prove every mutating route is wired.
  audit.auditMiddleware = true;
  audit.auditResource = resource;
  audit.auditAction = action;
  return audit;
}

module.exports = { auditMutation };

