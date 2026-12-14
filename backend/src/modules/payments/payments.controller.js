const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const { createPaymentSchema, updatePaymentSchema, listPaymentsQuerySchema } = require('./payments.validation');
const paymentService = require('./payments.service');
const auditService = require('../../services/audit.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listPaymentsQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await paymentService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await paymentService.getById(id));
});

const assignmentSummary = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await paymentService.getAssignmentSummary(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createPaymentSchema, req.body);
  const payment = await paymentService.create(payload, auditService.contextFromRequest(req));
  // The service wrote the audit row inside the same transaction.
  res.locals.auditRecorded = true;
  return success(res, payment, 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updatePaymentSchema, req.body);
  const payment = await paymentService.update(id, payload, auditService.contextFromRequest(req));
  res.locals.auditRecorded = true;
  return success(res, payment);
});

module.exports = { list, detail, assignmentSummary, create, update };
