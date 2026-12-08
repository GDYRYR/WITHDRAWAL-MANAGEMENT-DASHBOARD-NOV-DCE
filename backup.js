const { Redis } = require('@upstash/redis');
const { hasSameOrigin, isAuthenticated } = require('../lib/auth');

const backupKey = 'withdrawal-dashboard-backup';
const maxBackupBytes = 4_000_000;

function respond(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).json(body);
}

function validateBackup(value) {
  if (!value || !Array.isArray(value.clients) ||
      value.clients.some(client => !Array.isArray(client)) ||
      !Array.isArray(value.stages) || value.stages.length === 0 ||
      value.stages.some(stage => typeof stage !== 'string' || !stage.trim())) {
    return false;
  }
  return Buffer.byteLength(JSON.stringify(value), 'utf8') <= maxBackupBytes;
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const redis = Redis.fromEnv();
      const result = await redis.get(backupKey);
      return respond(res, 200, { result: result ?? null });
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return respond(res, 405, { error: 'Method not allowed.' });
    }

    if (!hasSameOrigin(req)) return respond(res, 403, { error: 'Request origin rejected.' });
    if (!isAuthenticated(req)) return respond(res, 401, { error: 'Admin sign-in required.' });
    if (!validateBackup(req.body)) {
      return respond(res, 400, { error: 'Backup must contain client records and workflow stages, and be smaller than 4 MB.' });
    }

    const redis = Redis.fromEnv();
    await redis.set(backupKey, req.body);
    return respond(res, 200, { saved: true });
  } catch (error) {
    console.error('Shared backup operation failed.', error);
    return respond(res, 500, { error: 'Shared database is unavailable.' });
  }
};
