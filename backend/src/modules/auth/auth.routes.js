const express = require('express');
const controller = require('./auth.controller');
const { requireAuth } = require('../../middleware/auth');
const { csrfProtection } = require('../../middleware/csrf');
const { createRateLimiter } = require('../../middleware/rate-limit');
const { LOGIN_RATE_WINDOW_MINUTES, LOGIN_RATE_MAX_ATTEMPTS } = require('../../config/env');

const router = express.Router();

// Auth payloads contain session-specific data and must never be cached.
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
  next();
});

const loginLimiter = createRateLimiter({
  windowMs: LOGIN_RATE_WINDOW_MINUTES * 60 * 1000,
  max: LOGIN_RATE_MAX_ATTEMPTS,
  name: 'login',
});

const tokenLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  name: 'auth-token',
});

const resetRequestLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  name: 'reset-request',
});

router.post('/login', loginLimiter, controller.login);
router.get('/activation/:token', tokenLimiter, controller.activationStatus);
router.post('/activate', tokenLimiter, controller.activate);
router.post('/password-reset/request', resetRequestLimiter, controller.requestReset);
router.post('/password-reset/confirm', tokenLimiter, controller.confirmReset);

router.get('/me', requireAuth, controller.me);
router.post('/logout', requireAuth, csrfProtection, controller.logout);
router.post('/logout-all', requireAuth, csrfProtection, controller.logoutAll);
router.post('/password', requireAuth, csrfProtection, controller.changePassword);
router.get('/sessions', requireAuth, controller.listSessions);
router.delete('/sessions/:sessionId', requireAuth, csrfProtection, controller.revokeSession);

module.exports = router;
