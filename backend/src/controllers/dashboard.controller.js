const { getSummary } = require('../services/dashboard.service');
const { success } = require('../utils/api-response');
const permissions = require('../authz/permissions');

async function getDashboardSummary(req, res, next) {
  try {
    // The permission is derived from the authenticated role on the server; the client
    // cannot request financial data it is not entitled to.
    const includeFinancialData = permissions.hasPermission(req.auth.employee.role, 'payments.read');
    const summary = await getSummary({ includeFinancialData });
    return success(res, summary);
  } catch (error) {
    return next(error);
  }
}

module.exports = { getDashboardSummary };
