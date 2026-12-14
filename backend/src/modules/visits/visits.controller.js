const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const {
  createVisitSchema,
  updateVisitSchema,
  saveResponsesSchema,
  listVisitsQuerySchema,
} = require('./visits.validation');
const visitService = require('./visits.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listVisitsQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await visitService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await visitService.getById(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createVisitSchema, req.body);
  return success(res, await visitService.create(payload), 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateVisitSchema, req.body);
  return success(res, await visitService.update(id, payload));
});

const saveResponses = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { responses } = parse(saveResponsesSchema, req.body);
  return success(res, await visitService.saveResponses(id, responses));
});

const submit = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await visitService.submit(id));
});

module.exports = { list, detail, create, update, saveResponses, submit };
