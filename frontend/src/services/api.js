const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api';

// The API authenticates with an HttpOnly session cookie and a script-readable CSRF
// cookie (double-submit). No token is ever stored in localStorage/sessionStorage.
const CSRF_COOKIE = 'ms_csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

let unauthorizedHandler = null;
let unauthorizedNotified = false;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler ?? null;
}

// Re-arms the single 401 notification (called after a successful login or bootstrap).
export function resetUnauthorizedNotification() {
  unauthorizedNotified = false;
}

function readCookie(name) {
  if (typeof document === 'undefined') return null;
  const entry = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!entry) return null;
  try {
    return decodeURIComponent(entry.slice(name.length + 1));
  } catch {
    return entry.slice(name.length + 1);
  }
}

export function getCsrfToken() {
  return readCookie(CSRF_COOKIE);
}

function announceUnauthorized() {
  if (unauthorizedNotified) return;
  unauthorizedNotified = true;
  unauthorizedHandler?.();
}

function buildHeaders(method, extraHeaders) {
  const headers = { Accept: 'application/json', ...(extraHeaders ?? {}) };
  if (!SAFE_METHODS.has(String(method).toUpperCase())) {
    const token = getCsrfToken();
    if (token) headers['x-csrf-token'] = token;
  }
  return headers;
}

async function send(path, { method = 'GET', body, headers, handleUnauthorized = true } = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: buildHeaders(method, body !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    // 403 stays a normal authorization error for the caller to render.
    if (response.status === 401 && handleUnauthorized) announceUnauthorized();

    const error = new Error(payload?.error?.message ?? `Request failed with status ${response.status}`);
    error.status = response.status;
    error.code = payload?.error?.code;
    error.details = payload?.error?.details;
    throw error;
  }

  resetUnauthorizedNotification();
  return { data: payload?.data ?? null, meta: payload?.meta ?? null, raw: payload };
}

async function request(path, options = {}) {
  const { data } = await send(path, options);
  return data;
}

async function requestList(path, options = {}) {
  const { data, meta } = await send(path, options);
  return { items: data ?? [], meta: meta ?? { total: 0 } };
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, value);
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}

export const api = {
  // --- authentication -------------------------------------------------------
  // The bootstrap call handles its own 401 (an anonymous visitor is expected) so it
  // never triggers the global sign-out handler.
  me: () => request('/auth/me', { handleUnauthorized: false }),
  login: (credentials) => request('/auth/login', { method: 'POST', body: credentials, handleUnauthorized: false }),
  activationStatus: (token) =>
    request(`/auth/activation/${encodeURIComponent(token)}`, { handleUnauthorized: false }),
  activate: (payload) => request('/auth/activate', { method: 'POST', body: payload, handleUnauthorized: false }),
  confirmPasswordReset: (payload) =>
    request('/auth/password-reset/confirm', { method: 'POST', body: payload, handleUnauthorized: false }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  logoutAll: () => request('/auth/logout-all', { method: 'POST' }),
  changePassword: (payload) => request('/auth/password', { method: 'POST', body: payload }),
  listSessions: () => request('/auth/sessions'),
  revokeSession: (sessionId) => request(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),

  getHealth: () => request('/health', { handleUnauthorized: false }),
  getDashboardSummary: () => request('/dashboard/summary'),

  listBrands: (params) => requestList(`/brands${buildQuery(params)}`),
  getBrand: (id) => request(`/brands/${id}`),
  createBrand: (data) => request('/brands', { method: 'POST', body: data }),
  updateBrand: (id, data) => request(`/brands/${id}`, { method: 'PATCH', body: data }),

  listBranches: (params) => requestList(`/branches${buildQuery(params)}`),
  getBranch: (id) => request(`/branches/${id}`),
  createBranch: (data) => request('/branches', { method: 'POST', body: data }),
  updateBranch: (id, data) => request(`/branches/${id}`, { method: 'PATCH', body: data }),

  listCampaigns: (params) => requestList(`/campaigns${buildQuery(params)}`),
  getCampaign: (id) => request(`/campaigns/${id}`),
  createCampaign: (data) => request('/campaigns', { method: 'POST', body: data }),
  updateCampaign: (id, data) => request(`/campaigns/${id}`, { method: 'PATCH', body: data }),
  addCampaignBranch: (id, data) => request(`/campaigns/${id}/branches`, { method: 'POST', body: data }),
  updateCampaignBranch: (id, campaignBranchId, data) => request(`/campaigns/${id}/branches/${campaignBranchId}`, { method: 'PATCH', body: data }),
  removeCampaignBranch: (id, campaignBranchId) => request(`/campaigns/${id}/branches/${campaignBranchId}`, { method: 'DELETE' }),
  setCampaignCriteria: (id, criteria) => request(`/campaigns/${id}/criteria`, { method: 'PUT', body: { criteria } }),

  listShoppers: (params) => requestList(`/shoppers${buildQuery(params)}`),
  getShopper: (id) => request(`/shoppers/${id}`),
  createShopper: (data) => request('/shoppers', { method: 'POST', body: data }),
  updateShopper: (id, data) => request(`/shoppers/${id}`, { method: 'PATCH', body: data }),

  listAssignments: (params) => requestList(`/assignments${buildQuery(params)}`),
  getAssignment: (id) => request(`/assignments/${id}`),
  createAssignment: (data) => request('/assignments', { method: 'POST', body: data }),
  updateAssignment: (id, data) => request(`/assignments/${id}`, { method: 'PATCH', body: data }),

  listVisits: (params) => requestList(`/visits${buildQuery(params)}`),
  getVisit: (id) => request(`/visits/${id}`),
  createVisit: (data) => request('/visits', { method: 'POST', body: data }),
  updateVisit: (id, data) => request(`/visits/${id}`, { method: 'PATCH', body: data }),
  saveVisitResponses: (id, responses) => request(`/visits/${id}/responses`, { method: 'PUT', body: { responses } }),
  submitVisit: (id) => request(`/visits/${id}/submit`, { method: 'POST' }),

  reviewQueue: (params) => requestList(`/reviews/queue${buildQuery(params)}`),
  listReviews: (params) => requestList(`/reviews${buildQuery(params)}`),
  visitReviewHistory: (visitId) => request(`/reviews/visits/${visitId}`),
  createReview: (data, { emergencyReason } = {}) =>
    request('/reviews', {
      method: 'POST',
      body: data,
      headers: emergencyReason ? { 'x-emergency-reason': emergencyReason } : undefined,
    }),

  listPayments: (params) => requestList(`/payments${buildQuery(params)}`),
  getPayment: (id) => request(`/payments/${id}`),
  createPayment: (data, { emergencyReason } = {}) =>
    request('/payments', {
      method: 'POST',
      body: data,
      headers: emergencyReason ? { 'x-emergency-reason': emergencyReason } : undefined,
    }),
  updatePayment: (id, data, { emergencyReason } = {}) =>
    request(`/payments/${id}`, {
      method: 'PATCH',
      body: data,
      headers: emergencyReason ? { 'x-emergency-reason': emergencyReason } : undefined,
    }),
  assignmentPaymentSummary: (id) => request(`/payments/assignments/${id}/summary`),

  // --- client billing (accounts receivable) ---------------------------------
  listInvoices: (params) => requestList(`/invoices${buildQuery(params)}`),
  getInvoice: (id) => request(`/invoices/${id}`),
  createInvoice: (data) => request('/invoices', { method: 'POST', body: data }),
  updateInvoice: (id, data) => request(`/invoices/${id}`, { method: 'PATCH', body: data }),
  issueInvoice: (id, data) => request(`/invoices/${id}/issue`, { method: 'POST', body: data }),
  voidInvoice: (id, data) => request(`/invoices/${id}/void`, { method: 'POST', body: data }),

  listClientPayments: (params) => requestList(`/client-payments${buildQuery(params)}`),
  getClientPayment: (id) => request(`/client-payments/${id}`),
  openInvoices: (brandId) => request(`/client-payments/open-invoices${buildQuery({ brandId })}`),
  createClientPayment: (data, { emergencyReason } = {}) =>
    request('/client-payments', {
      method: 'POST',
      body: data,
      headers: emergencyReason ? { 'x-emergency-reason': emergencyReason } : undefined,
    }),
  financialOverview: (params) => request(`/financials/overview${buildQuery(params)}`),
  financialReceivables: (params) => request(`/financials/receivables${buildQuery(params)}`),
  campaignFinancials: (params) => request(`/financials/campaigns${buildQuery(params)}`),
  revenueReport: (params) => request(`/financials/revenue${buildQuery(params)}`),
  clientDirectory: () => request('/financials/clients'),

  listEmployees: (params) => requestList(`/employees${buildQuery(params)}`),
  createEmployee: (data) => request('/employees', { method: 'POST', body: data }),
  updateEmployee: (id, data) => request(`/employees/${id}`, { method: 'PATCH', body: data }),
  issueEmployeeAccountLink: (id) => request(`/employees/${id}/account-link`, { method: 'POST' }),
  setEmployeeAccountStatus: (id, status) =>
    request(`/employees/${id}/account`, { method: 'PATCH', body: { status } }),
  listCriteria: (params) => requestList(`/criteria${buildQuery(params)}`),
  createCriterion: (data) => request('/criteria', { method: 'POST', body: data }),
  updateCriterion: (id, data) => request(`/criteria/${id}`, { method: 'PATCH', body: data }),
};
