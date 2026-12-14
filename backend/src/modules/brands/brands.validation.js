const { z, searchFilter, statusFilter, pageQuery } = require('../../utils/validation');

const brandStatus = z.enum(['active', 'inactive']);

const createBrandSchema = z.object({
  brandName: z.string().trim().min(2).max(150),
  industryType: z.string().trim().max(100).nullish(),
  contactName: z.string().trim().max(150).nullish(),
  contactEmail: z.string().trim().email().max(254).nullish(),
  contactPhone: z.string().trim().max(30).nullish(),
  status: brandStatus.optional(),
});

const updateBrandSchema = createBrandSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  'Provide at least one field to update.'
);

const listBrandsQuerySchema = z.object({
  ...pageQuery,
  search: searchFilter,
  status: statusFilter(brandStatus.options),
});

module.exports = { createBrandSchema, updateBrandSchema, listBrandsQuerySchema };
