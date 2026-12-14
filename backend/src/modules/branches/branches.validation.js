const { z, searchFilter, statusFilter, pageQuery } = require('../../utils/validation');

const branchStatus = z.enum(['active', 'inactive']);

const createBranchSchema = z.object({
  brandId: z.coerce.number().int().positive(),
  branchName: z.string().trim().min(2).max(150),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5).max(255),
  status: branchStatus.optional(),
});

const updateBranchSchema = z
  .object({
    brandId: z.coerce.number().int().positive().optional(),
    branchName: z.string().trim().min(2).max(150).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    address: z.string().trim().min(5).max(255).optional(),
    status: branchStatus.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const listBranchesQuerySchema = z.object({
  ...pageQuery,
  brandId: z.coerce.number().int().positive().optional(),
  search: searchFilter,
  city: searchFilter,
  status: statusFilter(branchStatus.options),
});

module.exports = { createBranchSchema, updateBranchSchema, listBranchesQuerySchema };
