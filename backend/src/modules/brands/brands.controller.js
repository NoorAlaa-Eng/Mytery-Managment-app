const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const { createBrandSchema, updateBrandSchema, listBrandsQuerySchema } = require('./brands.validation');
const brandService = require('./brands.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listBrandsQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await brandService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const brand = await brandService.getById(id);
  return success(res, brand);
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createBrandSchema, req.body);
  const brand = await brandService.create(payload);
  return success(res, brand, 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateBrandSchema, req.body);
  const brand = await brandService.update(id, payload);
  return success(res, brand);
});

module.exports = { list, detail, create, update };
