#!/usr/bin/env node
/**
 * Local-only issue of a password-reset link for an existing active account.
 * Email delivery is out of scope; the administrator hands the link over directly.
 *
 * Usage: npm run auth:reset-link -- --employee 1
 */

const { APP_BASE_URL } = require('../src/config/env');
const prisma = require('../src/config/prisma');
const authService = require('../src/services/auth.service');
const auditService = require('../src/services/audit.service');

function readEmployeeId(argv) {
  const index = argv.indexOf('--employee');
  if (index === -1 || !argv[index + 1]) return null;
  const value = Number(argv[index + 1]);
  return Number.isInteger(value) && value > 0 ? value : null;
}

async function main() {
  const employeeId = readEmployeeId(process.argv.slice(2));
  if (!employeeId) {
    console.error('Usage: npm run auth:reset-link -- --employee <employeeId>');
    process.exitCode = 1;
    return;
  }

  const employee = await prisma.employees.findUnique({
    where: { employee_id: employeeId },
    include: { employee_accounts: true },
  });

  if (!employee || !employee.employee_accounts) {
    throw new Error('No account exists for that employee.');
  }

  const result = await authService.requestPasswordReset(employee.email);
  if (!result) {
    throw new Error('Only active employees with active accounts can receive a reset link.');
  }

  await auditService.record({
    actorAccountId: result.accountId,
    actorRole: result.role,
    resource: 'employee_accounts',
    action: 'password_reset_request',
    resourceId: result.accountId,
    outcome: 'success',
    reason: 'local CLI administration',
  });

  console.log('');
  console.log(`Password reset link for ${result.employeeEmail}:`);
  console.log('');
  console.log(`  ${APP_BASE_URL}/reset-password?token=${result.token}`);
  console.log('');
  console.log(`Single use. Expires ${result.expiresAt.toISOString()}. This link is shown only once.`);
  console.log('');
}

main()
  .catch((error) => {
    console.error(`Reset link failed: ${error.code ? `${error.code} - ` : ''}${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
