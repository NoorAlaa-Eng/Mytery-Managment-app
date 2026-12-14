const argon2 = require('argon2');
const AppError = require('../utils/app-error');

const MIN_LENGTH = 12;
const MAX_LENGTH = 200;
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
};

// Hash of a value that is never a valid password. Verifying against it lets the login
// path perform the same Argon2id work when there is no real hash to check (unknown
// email, invited/disabled/locked account), so response time cannot reveal whether an
// account exists. Warmed at module load so the first such login is not slower.
let dummyHashPromise = argon2.hash('timing-equalisation-placeholder', ARGON2_OPTIONS);
dummyHashPromise.catch(() => {
  dummyHashPromise = null;
});

function assertPasswordPolicy(password, field = 'password') {
  if (typeof password !== 'string' || password.length < MIN_LENGTH) {
    throw new AppError(422, 'PASSWORD_POLICY', `Passwords must be at least ${MIN_LENGTH} characters long.`, {
      field,
      minLength: MIN_LENGTH,
    });
  }
  if (password.length > MAX_LENGTH) {
    throw new AppError(422, 'PASSWORD_POLICY', `Passwords must be at most ${MAX_LENGTH} characters long.`, {
      field,
      maxLength: MAX_LENGTH,
    });
  }
}

async function hashPassword(password) {
  assertPasswordPolicy(password);
  return argon2.hash(password, ARGON2_OPTIONS);
}

async function verifyHash(hash, password) {
  if (typeof password !== 'string') return false;
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

async function verifyPassword(hash, password) {
  if (!hash) return false;
  return verifyHash(hash, password);
}

/**
 * Always performs exactly one Argon2id verification.
 * Pass the stored hash when it exists, or null/undefined to burn the same work
 * without a real secret. The result is always false for a missing hash.
 */
async function verifyPasswordOrDummy(hash, password) {
  if (!hash) {
    if (!dummyHashPromise) {
      dummyHashPromise = argon2.hash('timing-equalisation-placeholder', ARGON2_OPTIONS);
    }
    const dummy = await dummyHashPromise;
    await verifyHash(dummy, password);
    return false;
  }
  return verifyHash(hash, password);
}

// Keeps the login path timing comparable when no account exists.
async function burnPasswordCheck(password) {
  await verifyPasswordOrDummy(null, password);
}

module.exports = {
  MIN_LENGTH,
  assertPasswordPolicy,
  hashPassword,
  verifyPassword,
  verifyPasswordOrDummy,
};
