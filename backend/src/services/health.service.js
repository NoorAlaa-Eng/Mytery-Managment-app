const prisma = require('../config/prisma');

async function checkDatabase() {
  const startedAt = process.hrtime.bigint();
  await prisma.$queryRaw`SELECT 1`;
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
  return { status: 'connected', latencyMs: Math.round(elapsedMs * 10) / 10 };
}

module.exports = { checkDatabase };
