const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { parse, idParam } = require('../../utils/validation');
const { createShopperSchema, updateShopperSchema, listShoppersQuerySchema } = require('./shoppers.validation');
const shopperService = require('./shoppers.service');

const list = asyncHandler(async (req, res) => {
  const query = parse(listShoppersQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await shopperService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await shopperService.getById(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createShopperSchema, req.body);
  return success(res, await shopperService.create(payload), 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateShopperSchema, req.body);
  return success(res, await shopperService.update(id, payload));
});

module.exports = { list, detail, create, update };
