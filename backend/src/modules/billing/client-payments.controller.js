const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam, z } = require('../../utils/validation');
const {
  createClientPaymentSchema,
  listClientPaymentsQuerySchema,
} = require('./billing.validation');
const clientPaymentsService = require('./client-payments.service');
const auditService = require('../../services/audit.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listClientPaymentsQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await clientPaymentsService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await clientPaymentsService.getById(id));
});

const openInvoices = asyncHandler(async (req, res) => {
  const { brandId } = parse(
    z.object({ brandId: z.coerce.number().int().positive() }),
    req.query
  );
  return success(res, await clientPaymentsService.openInvoices(brandId));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createClientPaymentSchema, req.body);
  const payment = await clientPaymentsService.create(
    payload,
    req.auth.employee.employee_id,
    auditService.contextFromRequest(req)
  );
  res.locals.auditRecorded = true;
  return success(res, payment, 201);
});

module.exports = { list, detail, openInvoices, create };
