/**
 * Test helpers: a small fetch double and session fixtures for the five roles.
 */

export const ROLE_FIXTURES = {
  administrator: {
    role: 'admin',
    applicationRole: 'administrator',
    permissions: [
      'dashboard.read', 'brands.read', 'brands.create', 'brands.update',
      'branches.read', 'branches.create', 'branches.update',
      'campaigns.read', 'campaigns.create', 'campaigns.update',
      'campaign_branches.create', 'campaign_branches.update', 'campaign_branches.delete',
      'campaign_criteria.update', 'shoppers.read', 'shoppers.create', 'shoppers.update',
      'employees.read', 'employees.manage', 'criteria.read', 'criteria.create', 'criteria.update',
      'assignments.read', 'assignments.create', 'assignments.update',
      'visits.read', 'visits.create', 'visits.update', 'visits.submit', 'visit_responses.save',
      'reviews.read', 'payments.read',
      'invoices.read', 'invoices.create', 'invoices.update', 'invoices.issue', 'invoices.void',
      'client_payments.read', 'financial_reports.read',
    ],
    emergencyPermissions: ['reviews.decide', 'payments.record', 'payments.update', 'client_payments.record'],
  },
  operations_manager: {
    role: 'manager',
    applicationRole: 'operations_manager',
    permissions: [
      'dashboard.read', 'brands.read', 'brands.create', 'brands.update',
      'branches.read', 'branches.create', 'branches.update',
      'campaigns.read', 'campaigns.create', 'campaigns.update',
      'campaign_branches.create', 'campaign_branches.update', 'campaign_branches.delete',
      'campaign_criteria.update', 'shoppers.read', 'shoppers.create', 'shoppers.update',
      'employees.read', 'criteria.read', 'criteria.create', 'criteria.update',
      'assignments.read', 'assignments.create', 'assignments.update', 'visits.read',
      'reviews.read', 'payments.read',
      'invoices.read', 'client_payments.read', 'financial_reports.read',
    ],
    emergencyPermissions: [],
  },
  campaign_manager: {
    role: 'campaign_manager',
    applicationRole: 'campaign_manager',
    permissions: [
      'dashboard.read', 'brands.read', 'branches.read',
      'campaigns.read', 'campaigns.create', 'campaigns.update',
      'campaign_branches.create', 'campaign_branches.update', 'campaign_branches.delete',
      'campaign_criteria.update', 'shoppers.read', 'criteria.read',
      'assignments.read', 'assignments.create', 'assignments.update',
      'visits.read', 'visits.create', 'visits.update', 'visits.submit', 'visit_responses.save',
    ],
    emergencyPermissions: [],
  },
  quality_reviewer: {
    role: 'reviewer',
    applicationRole: 'quality_reviewer',
    permissions: [
      'dashboard.read', 'campaigns.read', 'shoppers.read', 'criteria.read',
      'assignments.read', 'visits.read', 'reviews.read', 'reviews.decide',
    ],
    emergencyPermissions: [],
  },
  finance_officer: {
    role: 'finance',
    applicationRole: 'finance_officer',
    permissions: [
      'dashboard.read', 'campaigns.read', 'assignments.read', 'visits.read',
      'payments.read', 'payments.record', 'payments.update',
      'invoices.read', 'invoices.create', 'invoices.update', 'invoices.issue', 'invoices.void',
      'client_payments.read', 'client_payments.record', 'financial_reports.read',
    ],
    emergencyPermissions: [],
  },
};

export function sessionPayload(key, overrides = {}) {
  const fixture = ROLE_FIXTURES[key];
  return {
    employee: {
      employeeId: 100,
      fullName: `QA ${key}`,
      email: `qa.${key}@demo-agency.test`,
      role: fixture.role,
      applicationRole: fixture.applicationRole,
    },
    permissions: fixture.permissions,
    emergencyPermissions: fixture.emergencyPermissions,
    account: { accountId: 100, status: 'active', lastLoginAt: null },
    session: { sessionId: 1, expiresAt: '2099-01-01T00:00:00.000Z', lastUsedAt: '2026-12-11T00:00:00.000Z' },
    ...overrides,
  };
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

/**
 * Installs a fetch double. `routes` maps "METHOD /path" (path may be a prefix) to a
 * handler returning { status, body }.
 */
export function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const method = (options.method ?? 'GET').toUpperCase();
    const path = String(url).replace('http://localhost:5000/api', '');
    calls.push({ url: String(url), method, path, options });

    const key = `${method} ${path.split('?')[0]}`;
    const handler = routes[key] ?? routes[`${method} *`];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    const result = typeof handler === 'function' ? handler({ path, options }) : handler;
    return jsonResponse(result.status ?? 200, result.body ?? null);
  };
  return calls;
}

export function successBody(data, meta) {
  return { success: true, data, ...(meta ? { meta } : {}) };
}

export function errorBody(code, message, details) {
  return { success: false, error: { code, message, ...(details ? { details } : {}) } };
}
