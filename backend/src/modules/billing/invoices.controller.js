const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const {
  createInvoiceSchema,
  updateInvoiceSchema,
  issueInvoiceSchema,
  voidInvoiceSchema,
  listInvoicesQuerySchema,
} = require('./billing.validation');
const invoicesService = require('./invoices.service');
const auditService = require('../../services/audit.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listInvoicesQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await invoicesService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await invoicesService.getById(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createInvoiceSchema, req.body);
  const invoice = await invoicesService.create(payload, req.auth.employee.employee_id, auditService.contextFromRequest(req));
  res.locals.auditRecorded = true;
  return success(res, invoice, 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateInvoiceSchema, req.body);
  const invoice = await invoicesService.update(id, payload, auditService.contextFromRequest(req));
  res.locals.auditRecorded = true;
  return success(res, invoice);
});

const issue = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(issueInvoiceSchema, req.body);
  const invoice = await invoicesService.issue(id, payload, auditService.contextFromRequest(req));
  res.locals.auditRecorded = true;
  return success(res, invoice);
});

const voidInvoice = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(voidInvoiceSchema, req.body);
  const invoice = await invoicesService.voidInvoice(id, payload, auditService.contextFromRequest(req));
  res.locals.auditRecorded = true;
  return success(res, invoice);
});

module.exports = { list, detail, create, update, issue, voidInvoice };
