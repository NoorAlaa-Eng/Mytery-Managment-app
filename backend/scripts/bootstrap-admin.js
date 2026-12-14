#!/usr/bin/env node
/**
 * Local-only bootstrap for the first administrator account.
 * Creates an INVITED account for an existing active admin employee and prints a
 * single-use activation link. Never creates employees, passwords or public APIs.
 *
 * Usage: npm run auth:bootstrap -- --employee 1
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
    console.error('Usage: npm run auth:bootstrap -- --employee <employeeId>');
    process.exitCode = 1;
    return;
  }

  const result = await authService.bootstrapAdminAccount(employeeId);

  await auditService.record({
    actorRole: result.employee.role,
    resource: 'employee_accounts',
    action: 'invite',
    resourceId: result.accountId,
    outcome: 'success',
    reason: 'local CLI administrator bootstrap',
  });

  console.log('');
  console.log(`Invited administrator account created for employee #${result.employee.employee_id} (${result.employee.full_name}).`);
  console.log('No password was generated. The employee sets their own password using this link:');
  console.log('');
  console.log(`  ${APP_BASE_URL}/activate?token=${result.token}`);
  console.log('');
  console.log(`Single use. Expires ${result.expiresAt.toISOString()}. This link is shown only once.`);
  console.log('');
}

main()
  .catch((error) => {
    console.error(`Bootstrap failed: ${error.code ? `${error.code} - ` : ''}${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
