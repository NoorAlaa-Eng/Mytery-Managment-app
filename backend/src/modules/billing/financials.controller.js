const asyncHandler = require('../../utils/async-handler');
const { success } = require('../../utils/api-response');
const { parse } = require('../../utils/validation');
const { reportQuerySchema, revenueQuerySchema } = require('./billing.validation');
const financialsService = require('./financials.service');

const overview = asyncHandler(async (req, res) => {
  const query = parse(reportQuerySchema, req.query);
  return success(res, await financialsService.overview(query));
});

const receivables = asyncHandler(async (req, res) => {
  const query = parse(reportQuerySchema, req.query);
  return success(res, await financialsService.receivables(query));
});

const campaigns = asyncHandler(async (req, res) => {
  const query = parse(reportQuerySchema, req.query);
  return success(res, await financialsService.campaigns(query));
});

const revenue = asyncHandler(async (req, res) => {
  const query = parse(revenueQuerySchema, req.query);
  return success(res, await financialsService.revenue(query));
});

/**
 * Billing-scoped client directory: the brands a finance user may invoice. It exposes only
 * the identity of the client (id, name, status), never the operational brand record, so
 * the finance role can raise an invoice without receiving brands.read.
 */
const clients = asyncHandler(async (req, res) => {
  return success(res, await financialsService.clients());
});

module.exports = { overview, receivables, campaigns, revenue, clients };
