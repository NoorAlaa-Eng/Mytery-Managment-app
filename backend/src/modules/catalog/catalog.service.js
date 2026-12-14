const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toNumber } = require('../../utils/serialize');
const auditService = require('../../services/audit.service');
const authService = require('../../services/auth.service');

function mapEmployee(employee) {
  const account = employee.employee_accounts ?? null;
  return {
    employeeId: employee.employee_id,
    fullName: employee.full_name,
    email: employee.email,
    phone: employee.phone,
    role: employee.role,
    status: employee.status,
    reviewCount: employee._count ? employee._count.reportreviews : undefined,
    account: account
      ? {
          accountId: account.account_id,
          status: account.status,
          lastLoginAt: account.last_login_at ? account.last_login_at.toISOString() : null,
        }
      : null,
  };
}

async function assertEmployeeEmailAvailable(email, ignoreId) {
  const existing = await prisma.employees.findUnique({ where: { email } });
  if (existing && existing.employee_id !== ignoreId) {
    throw new AppError(409, 'DUPLICATE_EMPLOYEE_EMAIL', 'Another employee already uses this email address.');
  }
}

/**
 * A change is refused when it would leave the agency without a way back in: the last
 * active administrator cannot be demoted or deactivated, and nobody can do either to
 * themselves through the ordinary endpoint.
 */
async function assertAdminCoverageRetained(employee, payload, actorEmployeeId) {
  const demotes = payload.role !== undefined && payload.role !== employee.role && employee.role === 'admin';
  const deactivates = payload.status === 'inactive' && employee.status === 'active';
  if (!demotes && !deactivates) return;

  if (employee.employee_id === actorEmployeeId) {
    throw new AppError(
      409,
      'CANNOT_DEMOTE_SELF',
      'You cannot demote or deactivate your own employee record.'
    );
  }

  const remaining = await prisma.employees.count({
    where: { role: 'admin', status: 'active', employee_id: { not: employee.employee_id } },
  });
  if (remaining === 0) {
    throw new AppError(
      409,
      'LAST_ADMINISTRATOR',
      'At least one active administrator must remain.'
    );
  }
}

async function createEmployee(payload, audit = {}) {
  await assertEmployeeEmailAvailable(payload.email);

  return prisma.$transaction(async (tx) => {
    const employee = await tx.employees.create({
      data: {
        full_name: payload.fullName,
        email: payload.email,
        phone: payload.phone ?? null,
        role: payload.role,
        status: payload.status ?? 'active',
      },
    });

    let invitation = null;
    let createdAccount = null;
    if (payload.invite !== false) {
      const account = await tx.employee_accounts.create({
        data: { employee_id: employee.employee_id, status: 'invited', password_hash: null },
      });
      const token = await authService.issueTokenInTransaction(tx, {
        accountId: account.account_id,
        purpose: 'activation',
        ttlMinutes: authService.ACTIVATION_TTL_MINUTES,
        createdByAccountId: audit.actorAccountId ?? null,
      });
      await auditService.recordInTransaction(tx, {
        ...audit,
        resource: 'employee_accounts',
        action: 'invite',
        resourceId: account.account_id,
        outcome: 'success',
        reason: 'account created with the employee record',
      });
      invitation = {
        accountId: account.account_id,
        purpose: 'activation',
        token,
        expiresAt: new Date(Date.now() + authService.ACTIVATION_TTL_MINUTES * 60 * 1000),
      };
      createdAccount = { accountId: account.account_id, status: 'invited', lastLoginAt: null };
    }

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'employees',
      action: 'create',
      resourceId: employee.employee_id,
      outcome: 'success',
      reason: `role=${employee.role}`,
    });

    return {
      employee: { ...mapEmployee(employee), account: createdAccount },
      invitation,
      employeeEmail: employee.email,
    };
  });
}

async function updateEmployee(employeeId, payload, audit = {}, actorEmployeeId = null) {
  const employee = await prisma.employees.findUnique({ where: { employee_id: employeeId } });
  if (!employee) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'No employee exists with that id.');
  }

  if (payload.email !== undefined) {
    await assertEmployeeEmailAvailable(payload.email, employeeId);
  }
  await assertAdminCoverageRetained(employee, payload, actorEmployeeId);

  const data = {};
  if (payload.fullName !== undefined) data.full_name = payload.fullName;
  if (payload.email !== undefined) data.email = payload.email;
  if (payload.phone !== undefined) data.phone = payload.phone;
  if (payload.role !== undefined) data.role = payload.role;
  if (payload.status !== undefined) data.status = payload.status;

  const roleChanged = payload.role !== undefined && payload.role !== employee.role;
  const statusChanged = payload.status !== undefined && payload.status !== employee.status;

  // The historical actor_role must describe the change, so state the transition in the
  // reason: audit_logs is append-only and has no before/after columns by design.
  const changes = [];
  if (roleChanged) changes.push(`role ${employee.role} -> ${payload.role}`);
  if (statusChanged) changes.push(`status ${employee.status} -> ${payload.status}`);
  if (payload.fullName !== undefined && payload.fullName !== employee.full_name) changes.push('name updated');
  if (payload.email !== undefined && payload.email !== employee.email) changes.push('email updated');
  if (payload.phone !== undefined && payload.phone !== employee.phone) changes.push('phone updated');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.employees.update({
      where: { employee_id: employeeId },
      data,
      include: {
        _count: { select: { reportreviews: true } },
        employee_accounts: { select: { account_id: true, status: true, last_login_at: true } },
      },
    });

    // A different role or a deactivation must invalidate live sessions: the permission
    // set is derived from Employees.role, so an old session would otherwise keep a stale
    // interface. The next request re-reads the role anyway; this forces a clean sign-in.
    if (roleChanged || payload.status === 'inactive') {
      const accounts = await tx.employee_accounts.findMany({
        where: { employee_id: employeeId },
        select: { account_id: true },
      });
      if (accounts.length > 0) {
        await tx.sessions.updateMany({
          where: { revoked_at: null, account_id: { in: accounts.map((row) => row.account_id) } },
          data: { revoked_at: new Date() },
        });
      }
    }

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'employees',
      action: 'update',
      resourceId: employeeId,
      outcome: 'success',
      reason: changes.length ? changes.join('; ') : 'no effective change',
    });

    return mapEmployee(updated);
  });
}

async function listEmployees({ role, status, search, skip, take }) {
  const where = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { full_name: { contains: search } },
            { email: { contains: search } },
            { role: { contains: search } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.employees.count({ where }),
    prisma.employees.findMany({
      where,
      orderBy: { full_name: 'asc' },
      skip,
      take,
      include: {
        _count: { select: { reportreviews: true } },
        employee_accounts: { select: { account_id: true, status: true, last_login_at: true } },
      },
    }),
  ]);

  return { total, items: rows.map(mapEmployee) };
}

function mapCriterion(criterion) {
  return {
    criterionId: criterion.criterion_id,
    criterionName: criterion.criterion_name,
    description: criterion.description,
    responseType: criterion.response_type,
    maxScore: toNumber(criterion.max_score),
    status: criterion.status,
    campaignCount: criterion._count ? criterion._count.campaigncriteria : undefined,
  };
}

async function listCriteria({ responseType, status, search, skip, take }) {
  const where = {
    ...(responseType ? { response_type: responseType } : {}),
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { criterion_name: { contains: search } },
            { description: { contains: search } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.evaluationcriteria.count({ where }),
    prisma.evaluationcriteria.findMany({
      where,
      orderBy: { criterion_name: 'asc' },
      skip,
      take,
      include: { _count: { select: { campaigncriteria: true } } },
    }),
  ]);

  return { total, items: rows.map(mapCriterion) };
}

async function assertNameAvailable(criterionName, ignoreId) {
  const existing = await prisma.evaluationcriteria.findFirst({ where: { criterion_name: criterionName } });
  if (existing && existing.criterion_id !== ignoreId) {
    throw new AppError(409, 'DUPLICATE_CRITERION_NAME', 'A criterion with this name already exists.');
  }
}

async function createCriterion(payload) {
  await assertNameAvailable(payload.criterionName);

  const criterion = await prisma.evaluationcriteria.create({
    data: {
      criterion_name: payload.criterionName,
      description: payload.description ?? null,
      response_type: payload.responseType,
      max_score: payload.responseType === 'score' ? payload.maxScore.toFixed(2) : null,
      status: payload.status ?? 'active',
    },
  });

  return mapCriterion(criterion);
}

async function updateCriterion(criterionId, payload) {
  const existing = await prisma.evaluationcriteria.findUnique({
    where: { criterion_id: criterionId },
    include: { _count: { select: { campaigncriteria: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'CRITERION_NOT_FOUND', 'The requested criterion does not exist.');
  }

  if (payload.criterionName !== undefined) {
    await assertNameAvailable(payload.criterionName, criterionId);
  }

  if (payload.maxScore !== undefined) {
    if (existing.response_type !== 'score' && payload.maxScore !== null) {
      throw new AppError(422, 'MAX_SCORE_NOT_APPLICABLE', 'Only score criteria define a maximum score.');
    }
    if (existing.response_type === 'score' && (payload.maxScore === null || payload.maxScore === undefined)) {
      throw new AppError(422, 'MAX_SCORE_REQUIRED', 'A score criterion keeps a positive maximum score.');
    }
  }

  const data = {};
  if (payload.criterionName !== undefined) data.criterion_name = payload.criterionName;
  if (payload.description !== undefined) data.description = payload.description;
  if (payload.maxScore !== undefined) data.max_score = payload.maxScore === null ? null : payload.maxScore.toFixed(2);
  if (payload.status !== undefined) data.status = payload.status;

  const criterion = await prisma.evaluationcriteria.update({
    where: { criterion_id: criterionId },
    data,
    include: { _count: { select: { campaigncriteria: true } } },
  });

  return mapCriterion(criterion);
}

module.exports = { listEmployees, createEmployee, updateEmployee, listCriteria, createCriterion, updateCriterion };
