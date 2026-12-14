const { z, dateOnly, statusFilter, searchFilter, pageQuery } = require('../../utils/validation');

const assignmentStatus = z.enum(['assigned', 'in_progress', 'completed', 'cancelled']);

const createAssignmentSchema = z.object({
  campaignBranchId: z.coerce.number().int().positive(),
  shopperId: z.coerce.number().int().positive(),
  assignedDate: dateOnly.optional(),
  deadline: dateOnly,
  feeAmount: z.coerce.number().min(0).max(999999999),
  status: assignmentStatus.optional(),
});

const updateAssignmentSchema = z
  .object({
    deadline: dateOnly.optional(),
    feeAmount: z.coerce.number().min(0).max(999999999).optional(),
    status: assignmentStatus.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const listAssignmentsQuerySchema = z.object({
  ...pageQuery,
  campaignId: z.coerce.number().int().positive().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  shopperId: z.coerce.number().int().positive().optional(),
  status: statusFilter(assignmentStatus.options),
  overdue: z.enum(['true', 'false']).optional(),
  search: searchFilter,
});

module.exports = { createAssignmentSchema, updateAssignmentSchema, listAssignmentsQuerySchema };
