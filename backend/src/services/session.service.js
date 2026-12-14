const crypto = require('node:crypto');
const prisma = require('../config/prisma');
const { SESSION_IDLE_MINUTES, SESSION_ABSOLUTE_DAYS } = require('../config/env');

const IDLE_MS = SESSION_IDLE_MINUTES * 60 * 1000;
const ABSOLUTE_MS = SESSION_ABSOLUTE_DAYS * 24 * 60 * 60 * 1000;

function generateToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function hashesMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufferA = Buffer.from(a, 'hex');
  const bufferB = Buffer.from(b, 'hex');
  if (bufferA.length !== bufferB.length || bufferA.length === 0) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

function absoluteMaxAgeSeconds() {
  return Math.floor(ABSOLUTE_MS / 1000);
}

async function createSession({ accountId, ipAddress, userAgent }) {
  const token = generateToken();
  const csrfToken = generateToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ABSOLUTE_MS);

  const session = await prisma.sessions.create({
    data: {
      account_id: accountId,
      token_hash: sha256(token),
      csrf_token_hash: sha256(csrfToken),
      created_at: now,
      last_used_at: now,
      expires_at: expiresAt,
      ip_address: ipAddress ?? null,
      user_agent: userAgent ? String(userAgent).slice(0, 255) : null,
    },
  });

  return { token, csrfToken, session, expiresAt };
}

async function revokeSessionById(sessionId) {
  await prisma.sessions.updateMany({
    where: { session_id: sessionId, revoked_at: null },
    data: { revoked_at: new Date() },
  });
}

async function validateSession(token) {
  if (!token) return null;

  const session = await prisma.sessions.findUnique({
    where: { token_hash: sha256(token) },
    include: { employee_accounts: { include: { employees: true } } },
  });

  if (!session || session.revoked_at) return null;

  const now = new Date();
  if (session.expires_at <= now || now.getTime() - session.last_used_at.getTime() > IDLE_MS) {
    await revokeSessionById(session.session_id);
    return null;
  }

  const account = session.employee_accounts;
  const employee = account.employees;
  if (account.status !== 'active' || employee.status !== 'active') {
    await revokeSessionById(session.session_id);
    return null;
  }
  if (account.locked_until && account.locked_until > now) {
    return null;
  }

  await prisma.sessions.update({
    where: { session_id: session.session_id },
    data: { last_used_at: now },
  });

  return { session, account, employee };
}

async function revokeAllForAccount(accountId, exceptSessionId = null) {
  await prisma.sessions.updateMany({
    where: {
      account_id: accountId,
      revoked_at: null,
      ...(exceptSessionId ? { session_id: { not: exceptSessionId } } : {}),
    },
    data: { revoked_at: new Date() },
  });
}

async function listActiveSessions(accountId, currentSessionId) {
  const rows = await prisma.sessions.findMany({
    where: { account_id: accountId, revoked_at: null, expires_at: { gt: new Date() } },
    orderBy: { last_used_at: 'desc' },
  });

  return rows.map((row) => ({
    sessionId: Number(row.session_id),
    current: String(row.session_id) === String(currentSessionId),
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
  }));
}

module.exports = {
  generateToken,
  sha256,
  hashesMatch,
  absoluteMaxAgeSeconds,
  createSession,
  validateSession,
  revokeSessionById,
  revokeAllForAccount,
  listActiveSessions,
};
