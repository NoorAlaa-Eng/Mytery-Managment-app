const { z, dateOnly, searchFilter, statusFilter, pageQuery } = require('../../utils/validation');

const shopperStatus = z.enum(['active', 'inactive']);

const createShopperSchema = z.object({
  fullName: z.string().trim().min(3).max(150),
  phone: z.string().trim().min(6).max(30),
  email: z.string().trim().email().max(254).nullish(),
  city: z.string().trim().min(2).max(100),
  joinDate: dateOnly.optional(),
  status: shopperStatus.optional(),
});

const updateShopperSchema = z
  .object({
    fullName: z.string().trim().min(3).max(150).optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    email: z.string().trim().email().max(254).nullish(),
    city: z.string().trim().min(2).max(100).optional(),
    joinDate: dateOnly.optional(),
    status: shopperStatus.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const listShoppersQuerySchema = z.object({
  ...pageQuery,
  search: searchFilter,
  city: searchFilter,
  status: statusFilter(shopperStatus.options),
});

module.exports = { createShopperSchema, updateShopperSchema, listShoppersQuerySchema };
