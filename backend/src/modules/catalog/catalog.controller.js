const asyncHandler = require('../../utils/async-handler');
const AppError = require('../../utils/app-error');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const {
  employeeQuerySchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  accountStatusSchema,
  criterionQuerySchema,
  createCriterionSchema,
  updateCriterionSchema,
} = require('./catalog.validation');
const catalogService = require('./catalog.service');
const authService = require('../../services/auth.service');
const auditService = require('../../services/audit.service');
const { APP_BASE_URL } = require('../../config/env');

const employees = asyncHandler(async (req, res) => {
  const query = parse(employeeQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await catalogService.listEmployees({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

function linkFor(purpose, token) {
  const path = purpose === 'activation' ? '/activate' : '/reset-password';
  return `${APP_BASE_URL}${path}?token=${encodeURIComponent(token)}`;
}

const createEmployee = asyncHandler(async (req, res) => {
  const payload = parse(createEmployeeSchema, req.body);
  const result = await catalogService.createEmployee(payload, auditService.contextFromRequest(req));
  res.locals.auditRecorded = true;
  return success(
    res,
    {
      ...result.employee,
      invitation: result.invitation
        ? {
            purpose: result.invitation.purpose,
            expiresAt: result.invitation.expiresAt.toISOString(),
            link: linkFor(result.invitation.purpose, result.invitation.token),
          }
        : null,
    },
    201
  );
});

const updateEmployee = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateEmployeeSchema, req.body);
  const employee = await catalogService.updateEmployee(
    id,
    payload,
    auditService.contextFromRequest(req),
    req.auth.employee.employee_id
  );
  res.locals.auditRecorded = true;
  return success(res, employee);
});

const issueAccountLink = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const result = await authService.issueAccountLink(id, auditService.contextFromRequest(req));
  res.locals.auditRecorded = true;
  return success(res, {
    accountId: result.accountId,
    employeeId: result.employeeId,
    purpose: result.purpose,
    expiresAt: result.expiresAt.toISOString(),
    link: linkFor(result.purpose, result.token),
  });
});

const setAccountStatus = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(accountStatusSchema, req.body);
  if (payload.status === 'disabled' && id === req.auth.employee.employee_id) {
    throw new AppError(409, 'CANNOT_DISABLE_SELF', 'You cannot disable your own account.');
  }
  const result = await authService.setAccountStatus(
    id,
    payload.status,
    auditService.contextFromRequest(req)
  );
  res.locals.auditRecorded = true;
  return success(res, result);
});

const criteria = asyncHandler(async (req, res) => {
  const query = parse(criterionQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await catalogService.listCriteria({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const createCriterion = asyncHandler(async (req, res) => {
  const payload = parse(createCriterionSchema, req.body);
  return success(res, await catalogService.createCriterion(payload), 201);
});

const updateCriterion = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateCriterionSchema, req.body);
  return success(res, await catalogService.updateCriterion(id, payload));
});

module.exports = {
  employees,
  createEmployee,
  updateEmployee,
  issueAccountLink,
  setAccountStatus,
  criteria,
  createCriterion,
  updateCriterion,
};
