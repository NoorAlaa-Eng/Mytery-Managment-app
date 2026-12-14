const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const { createReviewSchema, reviewHistoryQuerySchema, queueQuerySchema } = require('./reviews.validation');
const reviewService = require('./reviews.service');
const auditService = require('../../services/audit.service');

const queue = asyncHandler(async (req, res) => {
  const query = parse(queueQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await reviewService.getQueue({ skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const list = asyncHandler(async (req, res) => {
  const query = parse(reviewHistoryQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await reviewService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const visitHistory = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await reviewService.historyForVisit(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createReviewSchema, req.body);
  const review = await reviewService.create(
    payload,
    auditService.contextFromRequest(req),
    req.auth.employee.employee_id
  );
  // The service wrote the audit row inside the same transaction.
  res.locals.auditRecorded = true;
  return success(res, review, 201);
});

module.exports = { queue, list, visitHistory, create };
