const { z, pageQuery } = require('../../utils/validation');

const decisionEnum = z.enum(['approved', 'rejected', 'correction_required']);

const createReviewSchema = z
  .object({
    visitId: z.coerce.number().int().positive(),
    decision: decisionEnum,
    feedback: z.string().trim().max(5000).nullish(),
  })
  .superRefine((value, ctx) => {
    if (value.decision !== 'approved' && (!value.feedback || value.feedback.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['feedback'],
        message: 'Feedback is required when a report is rejected or sent back for correction.',
      });
    }
  });

const reviewHistoryQuerySchema = z.object({
  ...pageQuery,
  decision: decisionEnum.optional(),
  visitId: z.coerce.number().int().positive().optional(),
  reviewerId: z.coerce.number().int().positive().optional(),
});

const queueQuerySchema = z.object({ ...pageQuery });

module.exports = { createReviewSchema, reviewHistoryQuerySchema, queueQuerySchema };
