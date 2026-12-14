const { z, dateOnly, idSchema, statusFilter, searchFilter, pageQuery } = require('../../utils/validation');

const invoiceStatus = z.enum(['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void']);
const pricingType = z.enum(['fixed', 'per_visit', 'custom']);
const paymentMethod = z.enum(['cash', 'bank_transfer', 'mobile_wallet', 'other']);

const money = z.coerce.number().min(0).max(9999999999);
const positiveMoney = z.coerce.number().positive().max(9999999999);

const invoiceItemSchema = z.object({
  campaignId: idSchema.nullish(),
  description: z.string().trim().min(1).max(255),
  pricingType,
  quantity: z.coerce.number().positive().max(99999),
  unitPrice: money,
});

const allocationsSchema = z
  .array(
    z.object({
      invoiceId: idSchema,
      amount: positiveMoney,
    })
  )
  .min(1)
  .max(20);

const createInvoiceSchema = z.object({
  brandId: idSchema,
  notes: z.string().trim().max(500).nullish(),
  items: z.array(invoiceItemSchema).min(1).max(30),
});

const updateInvoiceSchema = z
  .object({
    brandId: idSchema.optional(),
    notes: z.string().trim().max(500).nullish(),
    items: z.array(invoiceItemSchema).min(1).max(30).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const issueInvoiceSchema = z
  .object({
    issueDate: dateOnly.optional(),
    dueDate: dateOnly.optional(),
  })
  .default({});

const voidInvoiceSchema = z
  .object({
    reason: z.string().trim().min(3).max(200).optional(),
  })
  .default({});

const listInvoicesQuerySchema = z.object({
  ...pageQuery,
  brandId: z.coerce.number().int().positive().optional(),
  campaignId: z.coerce.number().int().positive().optional(),
  status: statusFilter(invoiceStatus.options),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  search: searchFilter,
});

const createClientPaymentSchema = z.object({
  brandId: idSchema,
  paymentDate: dateOnly,
  amount: positiveMoney,
  paymentMethod,
  transactionReference: z.string().trim().max(100).nullish(),
  notes: z.string().trim().max(500).nullish(),
  allocations: allocationsSchema,
});

const listClientPaymentsQuerySchema = z.object({
  ...pageQuery,
  brandId: z.coerce.number().int().positive().optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  search: searchFilter,
});

const reportQuerySchema = z.object({
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  brandId: z.coerce.number().int().positive().optional(),
});

const revenueQuerySchema = reportQuerySchema.extend({
  groupBy: z.enum(['brand', 'month']).optional(),
});

module.exports = {
  createInvoiceSchema,
  updateInvoiceSchema,
  issueInvoiceSchema,
  voidInvoiceSchema,
  listInvoicesQuerySchema,
  createClientPaymentSchema,
  listClientPaymentsQuerySchema,
  reportQuerySchema,
  revenueQuerySchema,
};
