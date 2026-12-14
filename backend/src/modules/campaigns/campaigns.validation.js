const { z, dateOnly, optionalDateOnly, searchFilter, statusFilter, pageQuery } = require('../../utils/validation');

const campaignStatus = z.enum(['draft', 'active', 'completed', 'cancelled']);

const campaignBranchInput = z.object({
  branchId: z.coerce.number().int().positive(),
  plannedVisitCount: z.coerce.number().int().min(1).max(999).optional(),
  scheduledStartDate: optionalDateOnly.optional(),
  scheduledEndDate: optionalDateOnly.optional(),
});

const campaignCriteriaInput = z.object({
  criterionId: z.coerce.number().int().positive(),
  weight: z.coerce.number().min(0).max(100),
  isRequired: z.boolean().optional(),
  displayOrder: z.coerce.number().int().min(0).max(999).optional(),
});

const dateRangeRefinement = (value) =>
  !value.startDate || !value.endDate || value.endDate >= value.startDate;

const createCampaignSchema = z
  .object({
    brandId: z.coerce.number().int().positive(),
    campaignName: z.string().trim().min(3).max(150),
    description: z.string().trim().max(5000).nullish(),
    startDate: dateOnly,
    endDate: dateOnly,
    status: campaignStatus.optional(),
    branches: z.array(campaignBranchInput).max(100).optional(),
    criteria: z.array(campaignCriteriaInput).max(50).optional(),
  })
  .refine(dateRangeRefinement, { message: 'endDate must be on or after startDate.', path: ['endDate'] });

const updateCampaignSchema = z
  .object({
    brandId: z.coerce.number().int().positive().optional(),
    campaignName: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().max(5000).nullish(),
    startDate: dateOnly.optional(),
    endDate: dateOnly.optional(),
    status: campaignStatus.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.')
  .refine(dateRangeRefinement, { message: 'endDate must be on or after startDate.', path: ['endDate'] });

const addCampaignBranchSchema = campaignBranchInput;

const updateCampaignBranchSchema = z
  .object({
    plannedVisitCount: z.coerce.number().int().min(1).max(999).optional(),
    scheduledStartDate: optionalDateOnly.optional(),
    scheduledEndDate: optionalDateOnly.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const setCampaignCriteriaSchema = z.object({
  criteria: z.array(campaignCriteriaInput).min(1).max(50),
});

const listCampaignsQuerySchema = z.object({
  ...pageQuery,
  brandId: z.coerce.number().int().positive().optional(),
  status: statusFilter(campaignStatus.options),
  search: searchFilter,
});

module.exports = {
  createCampaignSchema,
  updateCampaignSchema,
  addCampaignBranchSchema,
  updateCampaignBranchSchema,
  setCampaignCriteriaSchema,
  listCampaignsQuerySchema,
};
