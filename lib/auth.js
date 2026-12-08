const crypto = require('node:crypto');

const cookieName = 'withdrawal_admin_session';
const sessionDurationSeconds = 8 * 60 * 60;

function getSecrets() {
  const password = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.SESSION_SECRET;
  if (!password || password.length < 16 || !sessionSecret || sessionSecret.length < 32) {
    throw new Error('ADMIN_PASSWORD and SESSION_SECRET must be configured with strong values.');
  }
  return { password, sessionSecret };
}

function safeEqual(left, right) {
  const leftHash = crypto.createHash('sha256').update(left).digest();
  const rightHash = crypto.createHash('sha256').update(right).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

function sign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function readCookie(req, name) {
  const cookies = (req.headers.cookie || '').split(';');
  const cookie = cookies.map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  return cookie ? cookie.slice(name.length + 1) : '';
}

function isAuthenticated(req) {
  const { sessionSecret } = getSecrets();
  const token = readCookie(req, cookieName);
  const separator = token.lastIndexOf('.');
  if (separator < 1) return false;

  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  if (!safeEqual(signature, sign(payload, sessionSecret))) return false;

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return session.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function createSession() {
  const { sessionSecret } = getSecrets();
  const payload = Buffer.from(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + sessionDurationSeconds
  })).toString('base64url');
  return `${payload}.${sign(payload, sessionSecret)}`;
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionDurationSeconds}${secure}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
}

function hasSameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

module.exports = {
  clearSessionCookie,
  createSession,
  getSecrets,
  hasSameOrigin,
  isAuthenticated,
  safeEqual,
  setSessionCookie
};
