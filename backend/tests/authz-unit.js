/**
 * Unit checks for the central permission map.
 * Run: node tests/authz-unit.js
 * Prints one PASS/FAIL line per invariant and exits non-zero on any failure.
 */

const assert = require('node:assert/strict');
const permissions = require('../src/authz/permissions');

const results = [];

function check(label, fn) {
  try {
    fn();
    results.push([true, label]);
  } catch (error) {
    results.push([false, `${label} -> ${error.message}`]);
  }
}

const ALL_ROLES = ['admin', 'manager', 'campaign_manager', 'reviewer', 'finance'];

check('permission identifiers are unique', () => {
  assert.equal(new Set(permissions.PERMISSIONS).size, permissions.PERMISSIONS.length);
});

check('every grant references a known permission', () => {
  for (const [role, list] of Object.entries(permissions.ROLE_PERMISSIONS)) {
    for (const permission of list) {
      assert.ok(permissions.isKnownPermission(permission), `${role} grants unknown ${permission}`);
    }
  }
});

check('each segregated duty is held by exactly one ordinary role', () => {
  const holders = (duty) =>
    Object.entries(permissions.ROLE_PERMISSIONS)
      .filter(([, list]) => list.includes(duty))
      .map(([role]) => role);

  assert.deepEqual(holders('reviews.decide'), ['quality_reviewer']);
  assert.deepEqual(holders('payments.record'), ['finance_officer']);
  assert.deepEqual(holders('payments.update'), ['finance_officer']);
});

check('the administrator holds no segregated duty in its ordinary map', () => {
  for (const duty of permissions.SEGREGATED_DUTIES) {
    assert.equal(permissions.hasPermission('admin', duty), false, `administrator must not hold ${duty}`);
  }
});

check('administrator break-glass covers exactly the segregated duties', () => {
  assert.deepEqual(
    [...permissions.emergencyPermissionsFor('admin')].sort(),
    [...permissions.SEGREGATED_DUTIES].sort()
  );
});

check('only the administrator has break-glass permissions', () => {
  for (const role of ['manager', 'campaign_manager', 'reviewer', 'finance']) {
    assert.equal(permissions.emergencyPermissionsFor(role).length, 0, `${role} must not break glass`);
  }
});

check('unknown roles hold no permissions', () => {
  assert.deepEqual(permissions.permissionsFor('superuser'), []);
  assert.equal(permissions.hasPermission('superuser', 'brands.read'), false);
  assert.equal(permissions.canUseEmergency('superuser', 'reviews.decide'), false);
  assert.equal(permissions.applicationRole('superuser'), null);
});

check('undefined permissions are denied for every role', () => {
  for (const role of ALL_ROLES) {
    assert.equal(permissions.hasPermission(role, 'brands.destroy'), false);
    assert.equal(permissions.hasPermission(role, ''), false);
    assert.equal(permissions.canUseEmergency(role, 'payments.destroy'), false);
  }
});

check('role aliases match the approved application role names', () => {
  assert.equal(permissions.applicationRole('admin'), 'administrator');
  assert.equal(permissions.applicationRole('manager'), 'operations_manager');
  assert.equal(permissions.applicationRole('campaign_manager'), 'campaign_manager');
  assert.equal(permissions.applicationRole('reviewer'), 'quality_reviewer');
  assert.equal(permissions.applicationRole('finance'), 'finance_officer');
});

check('separation of duties is enforced in the map', () => {
  assert.equal(permissions.hasPermission('campaign_manager', 'reviews.decide'), false);
  assert.equal(permissions.hasPermission('campaign_manager', 'payments.record'), false);
  assert.equal(permissions.hasPermission('manager', 'reviews.decide'), false);
  assert.equal(permissions.hasPermission('manager', 'payments.record'), false);
  assert.equal(permissions.hasPermission('reviewer', 'payments.record'), false);
  assert.equal(permissions.hasPermission('reviewer', 'payments.update'), false);
  assert.equal(permissions.hasPermission('finance', 'reviews.decide'), false);
  assert.equal(permissions.hasPermission('reviewer', 'reviews.decide'), true);
  assert.equal(permissions.hasPermission('finance', 'payments.record'), true);
});

check('every role can at least read the dashboard', () => {
  for (const role of ALL_ROLES) {
    assert.equal(permissions.hasPermission(role, 'dashboard.read'), true, `${role} cannot read the dashboard`);
  }
});

check('role totals match the approved matrix', () => {
  const expected = { admin: 39, manager: 30, campaign_manager: 20, reviewer: 8, finance: 15 };
  for (const [role, total] of Object.entries(expected)) {
    assert.equal(permissions.permissionsFor(role).length, total, `${role} should hold ${total} permissions`);
  }
});

check('only administrators can manage employees and their accounts', () => {
  assert.equal(permissions.isKnownPermission('employees.manage'), true);
  assert.equal(permissions.hasPermission('admin', 'employees.manage'), true);
  for (const role of ['manager', 'campaign_manager', 'reviewer', 'finance']) {
    assert.equal(permissions.hasPermission(role, 'employees.manage'), false, `${role} must not manage employees`);
  }
});

check('employee administration is not a break-glass capability', () => {
  assert.equal(permissions.canUseEmergency('admin', 'employees.manage'), false);
  assert.equal(permissions.hasPermission('admin', 'employees.read'), true);
});

check('reviewers and finance officers cannot read client directories', () => {
  for (const role of ['reviewer', 'finance']) {
    assert.equal(permissions.hasPermission(role, 'brands.read'), false, `${role} must not read brands`);
    assert.equal(permissions.hasPermission(role, 'branches.read'), false, `${role} must not read branches`);
  }
});

check('finance officers hold no shopper or review information', () => {
  assert.equal(permissions.hasPermission('finance', 'shoppers.read'), false);
  assert.equal(permissions.hasPermission('finance', 'reviews.read'), false);
  assert.equal(permissions.hasPermission('finance', 'visits.read'), true);
});

check('financial information follows the approved policy', () => {
  // The finance officer owns the receivables workflow.
  for (const permission of [
    'invoices.read', 'invoices.create', 'invoices.update', 'invoices.issue', 'invoices.void',
    'client_payments.read', 'client_payments.record', 'financial_reports.read',
  ]) {
    assert.equal(permissions.hasPermission('finance', permission), true, `finance should hold ${permission}`);
  }

  // Operations managers keep read-only financial visibility, consistent with payments.read.
  for (const permission of ['invoices.read', 'client_payments.read', 'financial_reports.read']) {
    assert.equal(permissions.hasPermission('manager', permission), true, `manager should read ${permission}`);
  }
  for (const permission of ['invoices.create', 'invoices.update', 'invoices.issue', 'invoices.void', 'client_payments.record']) {
    assert.equal(permissions.hasPermission('manager', permission), false, `manager must not hold ${permission}`);
  }

  // Campaign managers and reviewers see no client money at all.
  for (const role of ['campaign_manager', 'reviewer']) {
    for (const permission of [
      'invoices.read', 'invoices.create', 'invoices.update', 'invoices.issue', 'invoices.void',
      'client_payments.read', 'client_payments.record', 'financial_reports.read',
    ]) {
      assert.equal(permissions.hasPermission(role, permission), false, `${role} must not hold ${permission}`);
    }
  }
});

check('campaign managers hold no review information', () => {
  assert.equal(permissions.hasPermission('campaign_manager', 'reviews.read'), false);
  assert.equal(permissions.hasPermission('campaign_manager', 'reviews.decide'), false);
});

check('operations managers cannot author visit evidence', () => {
  assert.equal(permissions.hasPermission('manager', 'visits.read'), true);
  for (const permission of ['visits.create', 'visits.update', 'visits.submit', 'visit_responses.save']) {
    assert.equal(permissions.hasPermission('manager', permission), false, `manager must not hold ${permission}`);
  }
});

for (const [passed, label] of results) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
}
console.log('');
console.log(`RESULT: ${results.filter((row) => row[0]).length} passed, ${results.filter((row) => !row[0]).length} failed`);
process.exit(results.some((row) => !row[0]) ? 1 : 0);
