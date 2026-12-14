const prisma = require('../config/prisma');
const AppError = require('../utils/app-error');
const { ACCOUNT_LOCK_MINUTES, ACCOUNT_LOCK_THRESHOLD } = require('../config/env');
const passwordService = require('./password.service');
const sessionService = require('./session.service');
const auditService = require('./audit.service');
const { injectedFailure } = require('../utils/test-faults');

const ACTIVATION_TTL_MINUTES = 24 * 60;
const RESET_TTL_MINUTES = 30;
const GENERIC_ACTIVATION_ERROR = 'This activation link is invalid or has expired.';
const GENERIC_RESET_ERROR = 'This reset link is invalid or has expired.';
// Prisma names the relation after the composite FK; keep the generated name so a
// future `prisma db pull` does not break the include.
const ACCOUNT_RELATION = 'employee_accounts_password_reset_tokens_account_idToemployee_accounts';

function nowPlusMinutes(minutes) {
  return new Date(Date.now() + minutes * 60 * 1000);
}

async function issueTokenInTransaction(tx, { accountId, purpose, ttlMinutes, createdByAccountId = null }) {
  const rawToken = sessionService.generateToken();

  await tx.password_reset_tokens.updateMany({
    where: { account_id: accountId, purpose, used_at: null },
    data: { used_at: new Date() },
  });
  await tx.password_reset_tokens.create({
    data: {
      account_id: accountId,
      purpose,
      token_hash: sessionService.sha256(rawToken),
      expires_at: nowPlusMinutes(ttlMinutes),
      created_by_account_id: createdByAccountId,
    },
  });

  return rawToken;
}

async function issueToken({ accountId, purpose, ttlMinutes, createdByAccountId = null }) {
  let rawToken = null;
  await prisma.$transaction(async (tx) => {
    rawToken = await issueTokenInTransaction(tx, { accountId, purpose, ttlMinutes, createdByAccountId });
  });
  return rawToken;
}

async function bootstrapAdminAccount(employeeId) {
  const employee = await prisma.employees.findUnique({ where: { employee_id: employeeId } });
  if (!employee) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'No employee exists with that id.');
  }
  if (employee.status !== 'active') {
    throw new AppError(409, 'EMPLOYEE_INACTIVE', 'Only active employees can be bootstrapped.');
  }
  if (employee.role !== 'admin') {
    throw new AppError(409, 'EMPLOYEE_NOT_ADMIN', 'The bootstrap employee must have the admin role.');
  }

  const existingAdmin = await prisma.employee_accounts.findFirst({
    where: { employees: { role: 'admin' } },
  });
  if (existingAdmin) {
    throw new AppError(409, 'ADMIN_ALREADY_BOOTSTRAPPED', 'An administrator account already exists.');
  }

  const existingAccount = await prisma.employee_accounts.findUnique({ where: { employee_id: employeeId } });
  if (existingAccount) {
    throw new AppError(409, 'ACCOUNT_EXISTS', 'This employee already has an account.');
  }

  const account = await prisma.employee_accounts.create({
    data: {
      employee_id: employeeId,
      status: 'invited',
      password_hash: null,
    },
  });

  const token = await issueToken({
    accountId: account.account_id,
    purpose: 'activation',
    ttlMinutes: ACTIVATION_TTL_MINUTES,
    createdByAccountId: null,
  });

  return {
    accountId: account.account_id,
    employee,
    token,
    expiresAt: nowPlusMinutes(ACTIVATION_TTL_MINUTES),
  };
}

async function getActivationStatus(token) {
  if (!token) return { valid: false };
  const record = await prisma.password_reset_tokens.findUnique({
    where: { token_hash: sessionService.sha256(token) },
    include: { [ACCOUNT_RELATION]: { include: { employees: true } } },
  });

  const account = record ? record[ACCOUNT_RELATION] : null;
  const valid =
    record &&
    record.purpose === 'activation' &&
    !record.used_at &&
    record.expires_at > new Date() &&
    account.status === 'invited' &&
    account.employees.status === 'active';

  return valid ? { valid: true, employeeEmail: account.employees.email } : { valid: false };
}

async function activateAccount(token, password, audit = {}) {
  passwordService.assertPasswordPolicy(password);

  const record = await prisma.password_reset_tokens.findUnique({
    where: { token_hash: sessionService.sha256(token ?? '') },
    include: { [ACCOUNT_RELATION]: { include: { employees: true } } },
  });

  const account = record ? record[ACCOUNT_RELATION] : null;
  const valid =
    record &&
    record.purpose === 'activation' &&
    !record.used_at &&
    record.expires_at > new Date() &&
    account.status === 'invited' &&
    account.employees.status === 'active';

  if (!valid) {
    throw new AppError(400, 'ACTIVATION_INVALID', GENERIC_ACTIVATION_ERROR);
  }

  const passwordHash = await passwordService.hashPassword(password);

  await prisma.$transaction(async (tx) => {
    await tx.employee_accounts.update({
      where: { account_id: record.account_id },
      data: {
        password_hash: passwordHash,
        status: 'active',
        password_updated_at: new Date(),
        failed_login_count: 0,
        locked_until: null,
      },
    });
    await tx.password_reset_tokens.update({
      where: { token_id: record.token_id },
      data: { used_at: new Date() },
    });
    await tx.password_reset_tokens.updateMany({
      where: { account_id: record.account_id, used_at: null },
      data: { used_at: new Date() },
    });
    await auditService.recordInTransaction(tx, {
      ...audit,
      actorAccountId: record.account_id,
      actorRole: account.employees.role,
      resource: 'employee_accounts',
      action: 'activate',
      resourceId: record.account_id,
      outcome: 'success',
    });
  });

  return {
    accountId: record.account_id,
    employeeId: account.employee_id,
    employeeEmail: account.employees.email,
    role: account.employees.role,
  };
}
async function authenticate(email, password, { ipAddress, userAgent } = {}) {
  const employee = await prisma.employees.findUnique({
    where: { email },
    include: { employee_accounts: true },
  });

  const account = employee?.employee_accounts ?? null;
  const eligible = Boolean(employee && account && employee.status === 'active' && account.status === 'active');
  const locked = Boolean(eligible && account.locked_until && account.locked_until > new Date());

  // Exactly one Argon2id verification runs on every path, including unknown emails and
  // locked accounts, so the cost of a failed login does not depend on the account.
  const passwordMatches = await passwordService.verifyPasswordOrDummy(
    eligible ? account.password_hash : null,
    password
  );

  if (!eligible || locked || !passwordMatches) {
    if (eligible && !locked && !passwordMatches) {
      const nextCount = account.failed_login_count + 1;
      const lockUntil = nextCount >= ACCOUNT_LOCK_THRESHOLD ? nowPlusMinutes(ACCOUNT_LOCK_MINUTES) : null;
      await prisma.employee_accounts.update({
        where: { account_id: account.account_id },
        data: {
          failed_login_count: nextCount,
          ...(lockUntil ? { locked_until: lockUntil } : {}),
        },
      });
    }
    // The HTTP response is identical for every rejection. These identifiers are
    // internal only: the caller needs them to write an accurate audit row.
    return {
      ok: false,
      accountId: eligible ? account.account_id : null,
      role: employee ? employee.role : null,
    };
  }

  await prisma.employee_accounts.update({
    where: { account_id: account.account_id },
    data: { failed_login_count: 0, locked_until: null, last_login_at: new Date() },
  });

  const session = await sessionService.createSession({
    accountId: account.account_id,
    ipAddress,
    userAgent,
  });

  return { ok: true, employee, account, session };
}

async function changePassword({ accountId, currentSessionId, currentPassword, newPassword, audit = {} }) {
  const account = await prisma.employee_accounts.findUnique({
    where: { account_id: accountId },
    include: { employees: true },
  });

  if (!account || account.status !== 'active' || account.employees.status !== 'active') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
  }

  const valid = await passwordService.verifyPassword(account.password_hash, currentPassword);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'The current password is incorrect.');
  }

  passwordService.assertPasswordPolicy(newPassword, 'newPassword');
  if (currentPassword === newPassword) {
    throw new AppError(422, 'PASSWORD_UNCHANGED', 'The new password must differ from the current password.');
  }

  const passwordHash = await passwordService.hashPassword(newPassword);

  // Password change, session revocation and the audit row are one unit of work: either
  // all three commit or none of them do.
  await prisma.$transaction(async (tx) => {
    await tx.employee_accounts.update({
      where: { account_id: accountId },
      data: { password_hash: passwordHash, password_updated_at: new Date() },
    });

    await tx.sessions.updateMany({
      where: {
        account_id: accountId,
        revoked_at: null,
        ...(currentSessionId ? { session_id: { not: currentSessionId } } : {}),
      },
      data: { revoked_at: new Date() },
    });

    injectedFailure('session_revocation');

    await auditService.recordInTransaction(tx, {
      ...audit,
      actorAccountId: accountId,
      actorRole: account.employees.role,
      resource: 'employee_accounts',
      action: 'password_change',
      resourceId: accountId,
      outcome: 'success',
    });
  });
}

async function requestPasswordReset(email) {
  const employee = await prisma.employees.findUnique({
    where: { email },
    include: { employee_accounts: true },
  });

  const account = employee?.employee_accounts ?? null;
  if (!employee || !account || employee.status !== 'active' || account.status !== 'active') {
    return null;
  }

  const token = await issueToken({
    accountId: account.account_id,
    purpose: 'reset',
    ttlMinutes: RESET_TTL_MINUTES,
  });

  return {
    accountId: account.account_id,
    token,
    employeeEmail: employee.email,
    role: employee.role,
    expiresAt: nowPlusMinutes(RESET_TTL_MINUTES),
  };
}

async function confirmPasswordReset(token, newPassword, audit = {}) {
  passwordService.assertPasswordPolicy(newPassword);

  const record = await prisma.password_reset_tokens.findUnique({
    where: { token_hash: sessionService.sha256(token ?? '') },
    include: { [ACCOUNT_RELATION]: { include: { employees: true } } },
  });

  const account = record ? record[ACCOUNT_RELATION] : null;
  const valid =
    record &&
    record.purpose === 'reset' &&
    !record.used_at &&
    record.expires_at > new Date() &&
    account.status === 'active' &&
    account.employees.status === 'active';

  if (!valid) {
    throw new AppError(400, 'RESET_INVALID', GENERIC_RESET_ERROR);
  }

  const passwordHash = await passwordService.hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.employee_accounts.update({
      where: { account_id: record.account_id },
      data: { password_hash: passwordHash, password_updated_at: new Date(), failed_login_count: 0, locked_until: null },
    });
    await tx.password_reset_tokens.update({
      where: { token_id: record.token_id },
      data: { used_at: new Date() },
    });
    await tx.password_reset_tokens.updateMany({
      where: { account_id: record.account_id, used_at: null },
      data: { used_at: new Date() },
    });
    await tx.sessions.updateMany({
      where: { account_id: record.account_id, revoked_at: null },
      data: { revoked_at: new Date() },
    });

    await auditService.recordInTransaction(tx, {
      ...audit,
      actorAccountId: record.account_id,
      actorRole: account.employees.role,
      resource: 'employee_accounts',
      action: 'password_reset',
      resourceId: record.account_id,
      outcome: 'success',
    });
  });

  return {
    accountId: record.account_id,
    employeeEmail: account.employees.email,
    role: account.employees.role,
  };
}

/**
 * Issues the single-use link an administrator hands to an employee. Which link depends on
 * the account state, so the caller never has to reason about it:
 *   no account      -> created as `invited`, activation link (employee sets a password)
 *   invited         -> fresh activation link (replaces any previous one)
 *   active          -> password-reset link
 *   disabled        -> refused: enable the account first, or the link would be useless
 *
 * The account change, the token and the audit row commit together or not at all.
 */
async function issueAccountLink(employeeId, audit = {}) {
  const employee = await prisma.employees.findUnique({
    where: { employee_id: employeeId },
    include: { employee_accounts: true },
  });
  if (!employee) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'No employee exists with that id.');
  }
  if (employee.status !== 'active') {
    throw new AppError(409, 'EMPLOYEE_INACTIVE', 'Reactivate the employee before issuing a sign-in link.');
  }

  const account = employee.employee_accounts;
  if (account && account.status === 'disabled') {
    throw new AppError(409, 'ACCOUNT_DISABLED', 'Enable the account before issuing a sign-in link.');
  }

  const purpose = account && account.status === 'active' ? 'reset' : 'activation';
  const ttlMinutes = purpose === 'activation' ? ACTIVATION_TTL_MINUTES : RESET_TTL_MINUTES;

  return prisma.$transaction(async (tx) => {
    let accountId = account ? account.account_id : null;
    if (!accountId) {
      const created = await tx.employee_accounts.create({
        data: { employee_id: employeeId, status: 'invited', password_hash: null },
      });
      accountId = created.account_id;
    }

    const token = await issueTokenInTransaction(tx, {
      accountId,
      purpose,
      ttlMinutes,
      createdByAccountId: audit.actorAccountId ?? null,
    });

    await auditService.recordInTransaction(tx, {
      ...audit,
      actorRole: audit.actorRole !== undefined ? audit.actorRole : employee.role,
      resource: 'employee_accounts',
      action: purpose === 'activation' ? 'invite' : 'password_reset_request',
      resourceId: accountId,
      outcome: 'success',
      reason: purpose === 'activation' ? 'administrator issued an activation link' : 'administrator issued a reset link',
    });

    return {
      accountId,
      employeeId,
      employeeEmail: employee.email,
      purpose,
      token,
      expiresAt: nowPlusMinutes(ttlMinutes),
    };
  });
}

async function setAccountStatus(employeeId, status, audit = {}) {
  if (!['active', 'disabled'].includes(status)) {
    throw new AppError(422, 'STATUS_INVALID', 'Account status must be active or disabled.');
  }

  const account = await prisma.employee_accounts.findUnique({
    where: { employee_id: employeeId },
    include: { employees: true },
  });
  if (!account) {
    throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'No account exists for that employee.');
  }
  if (status === 'active' && !account.password_hash) {
    throw new AppError(409, 'ACTIVATION_REQUIRED', 'An invited account must be activated before it can be enabled.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.employee_accounts.update({
      where: { account_id: account.account_id },
      data: {
        status,
        ...(status === 'disabled' ? { locked_until: null, failed_login_count: 0 } : {}),
      },
    });
    if (status === 'disabled') {
      await tx.sessions.updateMany({
        where: { account_id: account.account_id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
    }
    await auditService.recordInTransaction(tx, {
      ...audit,
      actorRole: audit.actorRole !== undefined ? audit.actorRole : account.employees.role,
      resource: 'employee_accounts',
      action: status === 'disabled' ? 'disable' : 'enable',
      resourceId: account.account_id,
      outcome: 'success',
    });
  });

  return { accountId: account.account_id, employeeId, status, role: account.employees.role };
}

module.exports = {
  bootstrapAdminAccount,
  issueAccountLink,
  issueTokenInTransaction,
  getActivationStatus,
  activateAccount,
  authenticate,
  changePassword,
  requestPasswordReset,
  confirmPasswordReset,
  setAccountStatus,
  RESET_TTL_MINUTES,
  ACTIVATION_TTL_MINUTES,
};
