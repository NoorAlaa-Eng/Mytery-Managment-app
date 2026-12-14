const { z } = require('zod');

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the YYYY-MM-DD format.')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Not a valid calendar date.');

const optionalDateOnly = z.union([dateOnly, z.null()]);

const idSchema = z.coerce.number().int().positive();

const idParam = z.object({ id: idSchema });

const statusFilter = (values) => z.enum(values).optional();

const searchFilter = z.string().trim().min(1).max(120).optional();

const pageQuery = {
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
};

const money = z.coerce.number().min(0).max(9999999999);

function parse(schema, payload) {
  return schema.parse(payload ?? {});
}

module.exports = {
  z,
  dateOnly,
  optionalDateOnly,
  idSchema,
  idParam,
  statusFilter,
  searchFilter,
  pageQuery,
  money,
  parse,
};
