const { z } = require('../../utils/validation');

const tokenField = z.string().trim().min(10).max(200);
const passwordField = z.string().min(1).max(200);

const activateSchema = z.object({
  token: tokenField,
  password: passwordField,
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordField,
});

const resetRequestSchema = z.object({
  email: z.string().trim().email().max(254),
});

const resetConfirmSchema = z.object({
  token: tokenField,
  newPassword: passwordField,
});

const tokenParamSchema = z.object({ token: tokenField });
const sessionParamSchema = z.object({ sessionId: z.coerce.number().int().positive() });

module.exports = {
  activateSchema,
  loginSchema,
  changePasswordSchema,
  resetRequestSchema,
  resetConfirmSchema,
  tokenParamSchema,
  sessionParamSchema,
};
