const crypto = require('crypto');
const { promisify } = require('util');
const { User } = require('./models');

const scrypt = promisify(crypto.scrypt);
const COOKIE_NAME = 'glowx_session';
const SESSION_SECONDS = 8 * 60 * 60;

function sessionSecret() {
  const secret = process.env.SESSION_SECRET || '';
  if (Buffer.byteLength(secret) < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 characters.');
  }
  return secret;
}

function validatePassword(password) {
  return typeof password === 'string' && password.length >= 12 && password.length <= 256;
}

async function hashPassword(password) {
  if (!validatePassword(password)) {
    throw new Error('Password must be at least 12 characters.');
  }
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  if (!validatePassword(password) || typeof storedHash !== 'string') return false;
  const [algorithm, saltHex, derivedHex] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !/^[a-f0-9]{32}$/i.test(saltHex || '') || !/^[a-f0-9]{128}$/i.test(derivedHex || '')) {
    return false;
  }
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(actual, Buffer.from(derivedHex, 'hex'));
}

function makeSession(userId, sessionVersion = 0) {
  const payload = Buffer.from(JSON.stringify({
    sub: String(userId),
    version: sessionVersion,
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function readSession(token) {
  if (typeof token !== 'string') return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = crypto.createHmac('sha256', sessionSecret()).update(payload).digest();
  let actual;
  try {
    actual = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.sub || !Number.isInteger(data.exp) || data.exp <= Math.floor(Date.now() / 1000)) return null;
    return {
      userId: data.sub,
      version: Number.isInteger(data.version) ? data.version : 0,
    };
  } catch {
    return null;
  }
}

function cookieValue(req) {
  const cookies = (req.headers.cookie || '').split(';');
  const entry = cookies.find((cookie) => cookie.trim().startsWith(`${COOKIE_NAME}=`));
  return entry ? entry.trim().slice(COOKIE_NAME.length + 1) : '';
}

function setSessionCookie(res, userId, sessionVersion) {
  const secure = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${makeSession(userId, sessionVersion)}; HttpOnly; Path=/; Max-Age=${SESSION_SECONDS}; SameSite=Lax${secure ? '; Secure' : ''}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure ? '; Secure' : ''}`);
}

function publicUser(user) {
  return {
    id: String(user._id || user.id),
    email: user.email,
    role: user.role,
    active: user.active,
  };
}

async function authenticate(req, res, next) {
  try {
    const session = readSession(cookieValue(req));
    if (!session) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Authentication required' });
    }

    const user = await User.findById(session.userId).select('_id email role active session_version');
    if (!user || !user.active || user.session_version !== session.version) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = publicUser(user);
    return next();
  } catch (error) {
    console.error('Authentication failed:', error.message);
    return res.status(500).json({ error: 'Could not verify session' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' });
    }
    return next();
  };
}

module.exports = {
  authenticate,
  clearSessionCookie,
  hashPassword,
  makeSession,
  publicUser,
  requireRole,
  readSession,
  sessionSecret,
  setSessionCookie,
  validatePassword,
  verifyPassword,
};
