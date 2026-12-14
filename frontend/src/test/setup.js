import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

// The API client remembers one 401 per session; reset it between tests.
import { resetUnauthorizedNotification, setUnauthorizedHandler } from '../services/api';
import { __resetSessionCache } from '../auth/AuthContext';

beforeEach(() => {
  resetUnauthorizedNotification();
  __resetSessionCache();
  document.cookie = 'ms_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});

afterEach(() => {
  cleanup();
  setUnauthorizedHandler(null);
  resetUnauthorizedNotification();
  __resetSessionCache();
});
