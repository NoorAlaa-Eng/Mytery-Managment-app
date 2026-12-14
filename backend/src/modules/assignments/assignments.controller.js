const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const { createAssignmentSchema, updateAssignmentSchema, listAssignmentsQuerySchema } = require('./assignments.validation');
const assignmentService = require('./assignments.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listAssignmentsQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await assignmentService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await assignmentService.getById(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createAssignmentSchema, req.body);
  return success(res, await assignmentService.create(payload), 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateAssignmentSchema, req.body);
  return success(res, await assignmentService.update(id, payload));
});

module.exports = { list, detail, create, update };
