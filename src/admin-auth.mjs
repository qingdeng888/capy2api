import crypto from 'node:crypto';
import { cfg } from './config.mjs';
import { safeEqual, log } from './util.mjs';
import { store } from './store.mjs';

const COOKIE_NAME = 'capy_admin_session';
const PBKDF2_ROUNDS = 120000;
const sessions = new Map();

function hashPassword(plain, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(String(plain), s, PBKDF2_ROUNDS, 32, 'sha256').toString('hex');
  return { salt: s, hash };
}

function storedPassword() {
  return store.get().settings.adminPassword || null;
}

export function passwordConfigured() {
  return !!storedPassword() || !!cfg.ENV_ADMIN_PASSWORD;
}

export function verifyPassword(plain) {
  if (!plain) return false;
  const rec = storedPassword();
  if (rec && rec.salt && rec.hash) {
    return safeEqual(hashPassword(plain, rec.salt).hash, rec.hash);
  }
  if (cfg.ENV_ADMIN_PASSWORD) return safeEqual(plain, cfg.ENV_ADMIN_PASSWORD);
  return false;
}

export function setPassword(plain) {
  if (!plain || String(plain).length < 6) throw new Error('密码至少 6 位');
  store.get().settings.adminPassword = hashPassword(plain);
  store.save();
  sessions.clear();
  log('admin password updated; all sessions invalidated');
}

export function createSession() {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + cfg.SESSION_TTL_MS);
  return token;
}

export function validSession(token) {
  if (!token) return false;
  const exp = sessions.get(token);
  if (!exp) return false;
  if (Date.now() > exp) {
    sessions.delete(token);
    return false;
  }
  return true;
}

export function destroySession(token) {
  if (token) sessions.delete(token);
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try {
        out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
      }
    }
  }
  return out;
}

export function sessionToken(req) {
  return parseCookies(req)[COOKIE_NAME] || '';
}

export function isAuthed(req) {
  return passwordConfigured() && validSession(sessionToken(req));
}

function cookieHeader(token, maxAgeSec) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}`;
}

export function loginCookie(token) {
  return cookieHeader(token, Math.floor(cfg.SESSION_TTL_MS / 1000));
}

export function logoutCookie() {
  return cookieHeader('', 0);
}
