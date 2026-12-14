const AppError = require('../utils/app-error');
const { parseCookies, SESSION_COOKIE } = require('../utils/cookies');
const sessionService = require('../services/session.service');

async function requireAuth(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const result = await sessionService.validateSession(cookies[SESSION_COOKIE]);
    if (!result) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required.'));
    }
    req.auth = {
      session: result.session,
      account: result.account,
      employee: result.employee,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { requireAuth };
