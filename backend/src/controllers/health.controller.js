const { checkDatabase } = require('../services/health.service');
const { success, failure } = require('../utils/api-response');

async function getHealth(req, res) {
  const timestamp = new Date().toISOString();

  try {
    const database = await checkDatabase();
    return success(res, { api: 'ok', database: database.status, latencyMs: database.latencyMs, timestamp });
  } catch (error) {
    console.error('Health check failed:', error.message);
    return failure(res, 503, 'DATABASE_UNAVAILABLE', 'The API is running but the database is unreachable.');
  }
}

module.exports = { getHealth };
