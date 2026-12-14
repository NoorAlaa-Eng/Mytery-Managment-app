const { ZodError } = require('zod');
const { Prisma } = require('@prisma/client');
const AppError = require('../utils/app-error');
const { failure } = require('../utils/api-response');

// express.json() reports body-read failures with a `type` flag. Without these branches
// those client mistakes fall through to the generic handler and are reported as a 500.
const BODY_PARSER_FAILURES = {
  'entity.parse.failed': {
    status: 400,
    code: 'INVALID_JSON',
    message: 'The request body is not valid JSON.',
  },
  'entity.too.large': {
    status: 413,
    code: 'PAYLOAD_TOO_LARGE',
    message: 'The request body exceeds the allowed size.',
  },
};

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return failure(res, err.status, err.code, err.message, err.details);
  }

  if (err && Object.prototype.hasOwnProperty.call(BODY_PARSER_FAILURES, err.type)) {
    const bodyFailure = BODY_PARSER_FAILURES[err.type];
    return failure(res, bodyFailure.status, bodyFailure.code, bodyFailure.message);
  }

  if (err instanceof ZodError) {
    return failure(
      res,
      422,
      'VALIDATION_ERROR',
      'The request could not be validated.',
      err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return failure(res, 409, 'DUPLICATE_RECORD', 'A record with these unique values already exists.');
    }
    if (err.code === 'P2003') {
      return failure(res, 409, 'REFERENCE_CONFLICT', 'A referenced record does not exist or is still in use.');
    }
    if (err.code === 'P2025') {
      return failure(res, 404, 'RECORD_NOT_FOUND', 'The requested record does not exist.');
    }
    return failure(res, 400, 'DATABASE_REQUEST_ERROR', 'The database rejected the request.');
  }

  console.error(err);
  return failure(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred.');
}

module.exports = errorHandler;
