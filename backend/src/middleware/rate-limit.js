const AppError = require('../utils/app-error');

function createRateLimiter({ windowMs, max, name }) {
  const buckets = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }, Math.max(windowMs, 60_000));
  cleanup.unref?.();

  return function rateLimit(req, res, next) {
    const key = `${name}:${req.ip ?? 'unknown'}`;
    const now = Date.now();
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > max) {
      return next(new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Try again later.'));
    }
    return next();
  };
}

module.exports = { createRateLimiter };
