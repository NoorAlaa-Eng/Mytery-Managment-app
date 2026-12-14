const { z, dateOnly, searchFilter, statusFilter, pageQuery } = require('../../utils/validation');

const visitStatusFilter = z.enum(['draft', 'awaiting_review', 'approved', 'correction_required', 'rejected']);

const createVisitSchema = z.object({
  assignmentId: z.coerce.number().int().positive(),
  visitNumber: z.coerce.number().int().min(1).max(999).optional(),
  visitDate: dateOnly.optional(),
  generalNotes: z.string().trim().max(5000).nullish(),
});

const updateVisitSchema = z
  .object({
    visitDate: dateOnly.optional(),
    generalNotes: z.string().trim().max(5000).nullish(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const responseInput = z.object({
  campaignCriterionId: z.coerce.number().int().positive(),
  score: z.union([z.number().min(0).max(100), z.null()]).optional(),
  answerValue: z.union([z.string().trim().max(5000), z.null()]).optional(),
  comments: z.union([z.string().trim().max(5000), z.null()]).optional(),
});

const saveResponsesSchema = z.object({
  responses: z.array(responseInput).min(1).max(100),
});

const listVisitsQuerySchema = z.object({
  ...pageQuery,
  assignmentId: z.coerce.number().int().positive().optional(),
  campaignId: z.coerce.number().int().positive().optional(),
  shopperId: z.coerce.number().int().positive().optional(),
  status: statusFilter(visitStatusFilter.options),
  search: searchFilter,
});

module.exports = { createVisitSchema, updateVisitSchema, saveResponsesSchema, listVisitsQuerySchema };
