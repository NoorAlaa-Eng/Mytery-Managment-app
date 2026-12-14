/**
 * Central authorization model (Milestone 3, Phase 3).
 *
 * This file is the single source of truth for:
 *   * which database role values map to which application role,
 *   * every permission the API can require (`<resource>.<action>`),
 *   * which permissions each application role holds,
 *   * which permissions an administrator may only use as an audited break-glass
 *     action (separation of duties).
 *
 * Routes and controllers never compare role strings directly: they declare a
 * permission and `requirePermission` consults this map.
 */

// Employees.role is frozen by the database CHECK constraint; the application role
// names below are presentation and reporting labels only.
const ROLE_ALIASES = Object.freeze({
  admin: 'administrator',
  manager: 'operations_manager',
  campaign_manager: 'campaign_manager',
  reviewer: 'quality_reviewer',
  finance: 'finance_officer',
});

const PERMISSIONS = Object.freeze([
  'dashboard.read',

  'brands.read',
  'brands.create',
  'brands.update',

  'branches.read',
  'branches.create',
  'branches.update',

  'campaigns.read',
  'campaigns.create',
  'campaigns.update',

  'campaign_branches.create',
  'campaign_branches.update',
  'campaign_branches.delete',

  'campaign_criteria.update',

  'shoppers.read',
  'shoppers.create',
  'shoppers.update',

  'employees.read',
  'employees.manage',

  'criteria.read',
  'criteria.create',
  'criteria.update',

  'assignments.read',
  'assignments.create',
  'assignments.update',

  'visits.read',
  'visits.create',
  'visits.update',
  'visits.submit',

  'visit_responses.save',

  'reviews.read',
  'reviews.decide',

  'payments.read',
  'payments.record',
  'payments.update',

  'invoices.read',
  'invoices.create',
  'invoices.update',
  'invoices.issue',
  'invoices.void',

  'client_payments.read',
  'client_payments.record',

  'financial_reports.read',
]);

const PERMISSION_SET = new Set(PERMISSIONS);

// Report decisions and money movement are the segregated duties: each belongs to exactly
// one ordinary role (quality reviewer, finance officer). No other role holds them, and the
// administrator only reaches them through an audited break-glass call.
const SEGREGATED_DUTIES = Object.freeze([
  'reviews.decide',
  'payments.record',
  'payments.update',
  'client_payments.record',
]);

const READ_ONLY = Object.freeze(PERMISSIONS.filter((permission) => permission.endsWith('.read')));

const ROLE_PERMISSIONS = Object.freeze({
  administrator: Object.freeze(
    PERMISSIONS.filter((permission) => !SEGREGATED_DUTIES.includes(permission))
  ),

  operations_manager: Object.freeze([
    'dashboard.read',
    'brands.read',
    'brands.create',
    'brands.update',
    'branches.read',
    'branches.create',
    'branches.update',
    'campaigns.read',
    'campaigns.create',
    'campaigns.update',
    'campaign_branches.create',
    'campaign_branches.update',
    'campaign_branches.delete',
    'campaign_criteria.update',
    'shoppers.read',
    'shoppers.create',
    'shoppers.update',
    'employees.read',
    'criteria.read',
    'criteria.create',
    'criteria.update',
    'assignments.read',
    'assignments.create',
    'assignments.update',
    'visits.read',
    'reviews.read',
    'payments.read',
    'invoices.read',
    'client_payments.read',
    'financial_reports.read',
  ]),

  campaign_manager: Object.freeze([
    'dashboard.read',
    'brands.read',
    'branches.read',
    'campaigns.read',
    'campaigns.create',
    'campaigns.update',
    'campaign_branches.create',
    'campaign_branches.update',
    'campaign_branches.delete',
    'campaign_criteria.update',
    'shoppers.read',
    'criteria.read',
    'assignments.read',
    'assignments.create',
    'assignments.update',
    'visits.read',
    'visits.create',
    'visits.update',
    'visits.submit',
    'visit_responses.save',
  ]),

  quality_reviewer: Object.freeze([
    'dashboard.read',
    'campaigns.read',
    'shoppers.read',
    'criteria.read',
    'assignments.read',
    'visits.read',
    'reviews.read',
    'reviews.decide',
  ]),

  finance_officer: Object.freeze([
    'dashboard.read',
    'campaigns.read',
    'assignments.read',
    'visits.read',
    'payments.read',
    'payments.record',
    'payments.update',
    'invoices.read',
    'invoices.create',
    'invoices.update',
    'invoices.issue',
    'invoices.void',
    'client_payments.read',
    'client_payments.record',
    'financial_reports.read',
  ]),
});

// Break-glass capabilities. Administrator only, and only with a recorded reason.
const EMERGENCY_PERMISSIONS = Object.freeze({
  administrator: SEGREGATED_DUTIES,
});

function applicationRole(dbRole) {
  return Object.prototype.hasOwnProperty.call(ROLE_ALIASES, dbRole) ? ROLE_ALIASES[dbRole] : null;
}

function permissionsFor(dbRole) {
  const role = applicationRole(dbRole);
  if (!role) return [];
  const granted = ROLE_PERMISSIONS[role];
  return granted ? [...granted] : [];
}

function emergencyPermissionsFor(dbRole) {
  const role = applicationRole(dbRole);
  if (!role) return [];
  const granted = EMERGENCY_PERMISSIONS[role];
  return granted ? [...granted] : [];
}

function isKnownPermission(permission) {
  return PERMISSION_SET.has(permission);
}

function hasPermission(dbRole, permission) {
  if (!isKnownPermission(permission)) return false;
  return permissionsFor(dbRole).includes(permission);
}

function canUseEmergency(dbRole, permission) {
  if (!isKnownPermission(permission)) return false;
  return emergencyPermissionsFor(dbRole).includes(permission);
}

module.exports = {
  ROLE_ALIASES,
  PERMISSIONS,
  READ_ONLY,
  SEGREGATED_DUTIES,
  ROLE_PERMISSIONS,
  EMERGENCY_PERMISSIONS,
  applicationRole,
  permissionsFor,
  emergencyPermissionsFor,
  isKnownPermission,
  hasPermission,
  canUseEmergency,
};
