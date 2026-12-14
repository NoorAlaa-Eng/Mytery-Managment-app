/**
 * Frontend permission vocabulary and route requirements.
 *
 * A mirror of the backend permission contract, used only to decide what the
 * interface offers. The API remains authoritative: every request is authorized again on the
 * server, and a refusal is rendered as a 403 state rather than being hidden.
 */

export const ROUTE_PERMISSIONS = {
  dashboard: 'dashboard.read',
  campaigns: 'campaigns.read',
  assignments: 'assignments.read',
  visits: 'visits.read',
  reviews: 'reviews.read',
  brands: 'brands.read',
  branches: 'branches.read',
  shoppers: 'shoppers.read',
  employees: 'employees.read',
  payments: 'payments.read',
  criteria: 'criteria.read',
  financialOverview: 'financial_reports.read',
  invoices: 'invoices.read',
  clientPayments: 'client_payments.read',
  receivables: 'financial_reports.read',
  profitability: 'financial_reports.read',
};

export const PERMISSIONS = {
  brandsRead: 'brands.read',
  brandsCreate: 'brands.create',
  brandsUpdate: 'brands.update',

  branchesRead: 'branches.read',
  branchesCreate: 'branches.create',
  branchesUpdate: 'branches.update',

  campaignsRead: 'campaigns.read',
  campaignsCreate: 'campaigns.create',
  campaignsUpdate: 'campaigns.update',
  campaignBranchesCreate: 'campaign_branches.create',
  campaignBranchesUpdate: 'campaign_branches.update',
  campaignBranchesDelete: 'campaign_branches.delete',
  campaignCriteriaUpdate: 'campaign_criteria.update',

  shoppersRead: 'shoppers.read',
  shoppersCreate: 'shoppers.create',
  shoppersUpdate: 'shoppers.update',

  employeesRead: 'employees.read',
  employeesManage: 'employees.manage',

  criteriaRead: 'criteria.read',
  criteriaCreate: 'criteria.create',
  criteriaUpdate: 'criteria.update',

  assignmentsRead: 'assignments.read',
  assignmentsCreate: 'assignments.create',
  assignmentsUpdate: 'assignments.update',

  visitsRead: 'visits.read',
  visitsCreate: 'visits.create',
  visitsUpdate: 'visits.update',
  visitsSubmit: 'visits.submit',
  visitResponsesSave: 'visit_responses.save',

  reviewsRead: 'reviews.read',
  reviewsDecide: 'reviews.decide',

  paymentsRead: 'payments.read',
  paymentsRecord: 'payments.record',
  paymentsUpdate: 'payments.update',

  invoicesRead: 'invoices.read',
  invoicesCreate: 'invoices.create',
  invoicesUpdate: 'invoices.update',
  invoicesIssue: 'invoices.issue',
  invoicesVoid: 'invoices.void',

  clientPaymentsRead: 'client_payments.read',
  clientPaymentsRecord: 'client_payments.record',

  financialReportsRead: 'financial_reports.read',
};

// Break-glass affordances only appear when the role holds the emergency grant.
export const EMERGENCY_PERMISSIONS = {
  reviewsDecide: 'reviews.decide',
  paymentsRecord: 'payments.record',
  paymentsUpdate: 'payments.update',
  clientPaymentsRecord: 'client_payments.record',
};

/** Presentation labels for the five application roles reported by /api/auth/me. */
export const APPLICATION_ROLE_LABELS = {
  administrator: 'Administrator',
  operations_manager: 'Operations manager',
  campaign_manager: 'Campaign manager',
  quality_reviewer: 'Quality reviewer',
  finance_officer: 'Finance officer',
};

export function applicationRoleLabel(applicationRole) {
  return APPLICATION_ROLE_LABELS[applicationRole] ?? 'Employee';
}
