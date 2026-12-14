#!/usr/bin/env node
/**
 * Local-only account disablement / enablement.
 * Disabling revokes every active session immediately.
 * HTTP account administration arrives with the Phase 3 permission map.
 *
 * Usage: npm run auth:set-status -- --employee 1 --status disabled
 */

const prisma = require('../src/config/prisma');
const authService = require('../src/services/auth.service');

function readArg(argv, name) {
  const index = argv.indexOf(name);
  return index === -1 ? null : argv[index + 1] ?? null;
}

async function main() {
  const argv = process.argv.slice(2);
  const employeeId = Number(readArg(argv, '--employee'));
  const status = readArg(argv, '--status');

  if (!Number.isInteger(employeeId) || employeeId <= 0 || !status) {
    console.error('Usage: npm run auth:set-status -- --employee <employeeId> --status <active|disabled>');
    process.exitCode = 1;
    return;
  }

  // No authenticated actor exists in a CLI context: the audit row records the change
  // with a NULL actor and the CLI provenance, written inside the same transaction.
  const result = await authService.setAccountStatus(employeeId, status, {
    actorAccountId: null,
    actorRole: null,
    reason: 'local CLI administration',
  });
  console.log(`Account ${result.accountId} for employee ${result.employeeId} is now ${result.status}.`);
  if (result.status === 'disabled') console.log('All active sessions for this account were revoked.');
}

main()
  .catch((error) => {
    console.error(`Status change failed: ${error.code ? `${error.code} - ` : ''}${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
