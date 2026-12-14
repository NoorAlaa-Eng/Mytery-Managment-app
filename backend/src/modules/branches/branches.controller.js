const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const { createBranchSchema, updateBranchSchema, listBranchesQuerySchema } = require('./branches.validation');
const branchService = require('./branches.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listBranchesQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await branchService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await branchService.getById(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createBranchSchema, req.body);
  return success(res, await branchService.create(payload), 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateBranchSchema, req.body);
  return success(res, await branchService.update(id, payload));
});

module.exports = { list, detail, create, update };
