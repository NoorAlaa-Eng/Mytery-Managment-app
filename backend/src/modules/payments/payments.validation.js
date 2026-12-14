const { z, searchFilter, statusFilter, pageQuery } = require('../../utils/validation');

const paymentStatus = z.enum(['pending', 'paid', 'failed', 'cancelled']);
const paymentMethod = z.enum(['cash', 'bank_transfer', 'mobile_wallet', 'other']);

const dateTimeString = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Use an ISO-8601 date-time value.');

const createPaymentSchema = z
  .object({
    assignmentId: z.coerce.number().int().positive(),
    amount: z.coerce.number().positive().max(999999999),
    paymentStatus: paymentStatus.optional(),
    paymentMethod: paymentMethod.nullish(),
    paymentDate: z.union([dateTimeString, z.null()]).optional(),
    transactionReference: z.string().trim().max(100).nullish(),
  })
  .superRefine((value, ctx) => {
    const status = value.paymentStatus ?? 'pending';
    if (status === 'paid') {
      if (!value.paymentMethod) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['paymentMethod'], message: 'A paid payment needs a method.' });
      }
      if (!value.paymentDate) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['paymentDate'], message: 'A paid payment needs a date.' });
      }
    }
  });

const updatePaymentSchema = z
  .object({
    paymentStatus: paymentStatus.optional(),
    paymentMethod: paymentMethod.nullish(),
    paymentDate: z.union([dateTimeString, z.null()]).optional(),
    transactionReference: z.string().trim().max(100).nullish(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const listPaymentsQuerySchema = z.object({
  ...pageQuery,
  assignmentId: z.coerce.number().int().positive().optional(),
  campaignId: z.coerce.number().int().positive().optional(),
  shopperId: z.coerce.number().int().positive().optional(),
  status: statusFilter(paymentStatus.options),
  search: searchFilter,
});

module.exports = { createPaymentSchema, updatePaymentSchema, listPaymentsQuerySchema };
