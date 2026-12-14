const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { getPagination, paginationMeta } = require('../../utils/pagination');
const { z, parse, idParam, idSchema } = require('../../utils/validation');
const {
  createCampaignSchema,
  updateCampaignSchema,
  addCampaignBranchSchema,
  updateCampaignBranchSchema,
  setCampaignCriteriaSchema,
  listCampaignsQuerySchema,
} = require('./campaigns.validation');
const campaignService = require('./campaigns.service');

const branchParams = z.object({ id: idSchema, campaignBranchId: idSchema });

const list = asyncHandler(async (req, res) => {
  const query = parse(listCampaignsQuerySchema, req.query);
  const { page, pageSize, skip, take } = getPagination(query);
  const { total, items } = await campaignService.list({ ...query, skip, take });
  return success(res, items, 200, paginationMeta(total, page, pageSize));
});

const detail = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  return success(res, await campaignService.getById(id));
});

const create = asyncHandler(async (req, res) => {
  const payload = parse(createCampaignSchema, req.body);
  return success(res, await campaignService.create(payload), 201);
});

const update = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(updateCampaignSchema, req.body);
  return success(res, await campaignService.update(id, payload));
});

const addBranch = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const payload = parse(addCampaignBranchSchema, req.body);
  return success(res, await campaignService.addBranch(id, payload), 201);
});

const updateBranch = asyncHandler(async (req, res) => {
  const params = parse(branchParams, req.params);
  const payload = parse(updateCampaignBranchSchema, req.body);
  return success(res, await campaignService.updateBranch(params.id, params.campaignBranchId, payload));
});

const removeBranch = asyncHandler(async (req, res) => {
  const params = parse(branchParams, req.params);
  await campaignService.removeBranch(params.id, params.campaignBranchId);
  return success(res, { removed: true });
});

const setCriteria = asyncHandler(async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { criteria } = parse(setCampaignCriteriaSchema, req.body);
  return success(res, await campaignService.setCriteria(id, criteria));
});

module.exports = { list, detail, create, update, addBranch, updateBranch, removeBranch, setCriteria };
