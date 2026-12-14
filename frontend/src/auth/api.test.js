import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, resetUnauthorizedNotification, setUnauthorizedHandler } from '../services/api';
import { errorBody, mockFetch, successBody } from '../test/harness';

describe('API client', () => {
  beforeEach(() => {
    resetUnauthorizedNotification();
    setUnauthorizedHandler(null);
  });

  it('sends the session cookie on every request', async () => {
    const calls = mockFetch({ 'GET /dashboard/summary': { body: successBody({ counts: {} }) } });
    await api.getDashboardSummary();
    expect(calls[0].options.credentials).toBe('include');
  });

  it('adds the CSRF header to state-changing requests only', async () => {
    document.cookie = 'ms_csrf=abc123; path=/';
    const calls = mockFetch({
      'GET /brands': { body: successBody([]), meta: { total: 0 } },
      'POST /brands': { status: 201, body: successBody({ brandId: 5 }) },
      'PATCH /brands/5': { body: successBody({ brandId: 5 }) },
      'DELETE /campaigns/1/branches/2': { status: 204, body: null },
    });

    await api.listBrands();
    await api.createBrand({ brandName: 'QA brand' });
    await api.updateBrand(5, { status: 'inactive' });
    await api.removeCampaignBranch(1, 2);

    expect(calls[0].options.headers['x-csrf-token']).toBeUndefined();
    expect(calls[1].options.headers['x-csrf-token']).toBe('abc123');
    expect(calls[2].options.headers['x-csrf-token']).toBe('abc123');
    expect(calls[3].options.headers['x-csrf-token']).toBe('abc123');
  });

  it('sends the break-glass reason header only when supplied', async () => {
    document.cookie = 'ms_csrf=token; path=/';
    const calls = mockFetch({
      'POST /reviews': { status: 201, body: successBody({ reviewId: 1 }) },
    });

    await api.createReview({ visitId: 1, decision: 'approved' });
    await api.createReview({ visitId: 1, decision: 'approved' }, { emergencyReason: 'Reviewer unavailable' });

    expect(calls[0].options.headers['x-emergency-reason']).toBeUndefined();
    expect(calls[1].options.headers['x-emergency-reason']).toBe('Reviewer unavailable');
  });

  it('announces a 401 once and keeps 403 as a typed authorization error', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({
      'GET /dashboard/summary': { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
      'GET /payments': { status: 403, body: errorBody('FORBIDDEN', 'Your role is not permitted to perform this action.') },
    });

    await expect(api.getDashboardSummary()).rejects.toMatchObject({ status: 401 });
    await expect(api.getDashboardSummary()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    await expect(api.listPayments()).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not announce a 401 from the bootstrap call', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({
      'GET /auth/me': { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
    });

    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('re-arms the notification after a successful request', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockFetch({
      'GET /dashboard/summary': { status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') },
      'GET /health': { body: successBody({ api: 'ok' }) },
    });

    await expect(api.getDashboardSummary()).rejects.toMatchObject({ status: 401 });
    await api.getHealth();
    await expect(api.getDashboardSummary()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(2);
  });
});
