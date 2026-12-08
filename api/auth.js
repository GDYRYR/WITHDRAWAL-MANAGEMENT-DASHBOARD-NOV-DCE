const crypto = require('node:crypto');
const { Redis } = require('@upstash/redis');
const {
  clearSessionCookie,
  createSession,
  getSecrets,
  hasSameOrigin,
  isAuthenticated,
  safeEqual,
  setSessionCookie
} = require('../lib/auth');

function respond(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      return respond(res, 200, { authenticated: isAuthenticated(req) });
    }

    if (req.method === 'DELETE') {
      if (!hasSameOrigin(req)) return respond(res, 403, { error: 'Request origin rejected.' });
      clearSessionCookie(res);
      return respond(res, 200, { authenticated: false });
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST, DELETE');
      return respond(res, 405, { error: 'Method not allowed.' });
    }

    if (!hasSameOrigin(req)) return respond(res, 403, { error: 'Request origin rejected.' });

    const { password } = getSecrets();
    const submittedPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const redis = Redis.fromEnv();
    const forwardedFor = req.headers['x-forwarded-for'];
    const clientAddress = req.headers['x-real-ip'] || (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : 'unknown');
    const attemptKey = `withdrawal-dashboard-login:${crypto.createHash('sha256').update(clientAddress).digest('hex')}`;
    if (!safeEqual(submittedPassword, password)) {
      const attempts = await redis.incr(attemptKey);
      if (attempts === 1) await redis.expire(attemptKey, 900);
      if (attempts > 8) return respond(res, 429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' });
      return respond(res, 401, { error: 'Invalid password.' });
    }

    await redis.del(attemptKey);
    setSessionCookie(res, createSession());
    return respond(res, 200, { authenticated: true });
  } catch (error) {
    console.error('Admin authentication is unavailable.', error);
    return respond(res, 500, { error: 'Authentication is not configured correctly.' });
  }
};
