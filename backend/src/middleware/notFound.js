const AppError = require('../utils/app-error');

function notFound(req, res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `No route matches ${req.method} ${req.originalUrl}`));
}

module.exports = notFound;
