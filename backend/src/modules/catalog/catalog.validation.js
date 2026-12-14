const { z, searchFilter, statusFilter, pageQuery } = require('../../utils/validation');

const roleEnum = z.enum(['admin', 'manager', 'campaign_manager', 'reviewer', 'finance']);
const responseTypeEnum = z.enum(['score', 'text', 'yes_no']);
const recordStatus = z.enum(['active', 'inactive']);

const employeeQuerySchema = z.object({
  ...pageQuery,
  role: roleEnum.optional(),
  status: statusFilter(recordStatus.options),
  search: searchFilter,
});

const criterionQuerySchema = z.object({
  ...pageQuery,
  responseType: responseTypeEnum.optional(),
  status: statusFilter(recordStatus.options),
  search: searchFilter,
});

const maxScoreField = z.union([z.number().positive().max(100), z.null()]).optional();

const employeeFields = {
  fullName: z.string().trim().min(3).max(150),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(30).nullish(),
  role: roleEnum,
};

const createEmployeeSchema = z.object({
  fullName: employeeFields.fullName,
  email: employeeFields.email,
  phone: employeeFields.phone,
  role: employeeFields.role,
  status: recordStatus.optional(),
  invite: z.boolean().optional(),
});

const updateEmployeeSchema = z
  .object({
    fullName: employeeFields.fullName.optional(),
    email: employeeFields.email.optional(),
    phone: employeeFields.phone,
    role: employeeFields.role.optional(),
    status: recordStatus.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

const accountStatusSchema = z.object({
  status: z.enum(['active', 'disabled']),
});

const createCriterionSchema = z
  .object({
    criterionName: z.string().trim().min(3).max(150),
    description: z.string().trim().max(5000).nullish(),
    responseType: responseTypeEnum,
    maxScore: maxScoreField,
    status: recordStatus.optional(),
  })
  .refine((value) => value.responseType !== 'score' || (value.maxScore ?? null) !== null, {
    message: 'A score criterion needs a maximum score.',
    path: ['maxScore'],
  })
  .refine((value) => value.responseType === 'score' || value.maxScore == null, {
    message: 'Only score criteria carry a maximum score.',
    path: ['maxScore'],
  });

const updateCriterionSchema = z
  .object({
    criterionName: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().max(5000).nullish(),
    maxScore: maxScoreField,
    status: recordStatus.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

module.exports = {
  employeeQuerySchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  accountStatusSchema,
  criterionQuerySchema,
  createCriterionSchema,
  updateCriterionSchema,
};
