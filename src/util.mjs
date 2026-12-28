import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function localStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function log(...args) {
  console.log(localStamp(), ...args);
}

export function logDebug(enabled, ...args) {
  if (!enabled) return;
  console.log(localStamp(), '[debug]', ...args);
}

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function hourKey(d = new Date()) {
  return `${dayKey(d)}T${pad2(d.getHours())}`;
}

export function today() {
  return dayKey(new Date());
}

export function randomId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;
}

export function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function decodeJwt(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return null;
    const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export function maskSecret(value, head = 6, tail = 4) {
  const str = String(value || '');
  if (!str) return '';
  if (str.length <= head + tail) return `${str.slice(0, 2)}***`;
  return `${str.slice(0, head)}***${str.slice(-tail)}`;
}

export function formatDuration(ms) {
  if (!Number.isFinite(Number(ms)) || Number(ms) <= 0) return '0s';
  const s = Math.floor(Number(ms) / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export function parseRetryAfterMs(headers, bodyText) {
  const h = headers && typeof headers.get === 'function' ? headers.get('retry-after') : headers && headers['retry-after'];
  if (h) {
    const text = String(h).trim();
    if (/^\d+(?:\.\d+)?$/.test(text)) return Math.max(0, Number(text) * 1000);
    const at = Date.parse(text);
    if (!Number.isNaN(at)) return Math.max(0, at - Date.now());
  }
  const text = String(bodyText || '');
  const hm = text.match(/(\d+)\s*h(?:ours?)?(?:\s*(\d+)\s*m)?/i);
  if (hm) return (Number(hm[1]) * 60 + Number(hm[2] || 0)) * 60 * 1000;
  const m = text.match(/(\d+)\s*(?:m|min|minutes?)\b/i);
  if (m) return Number(m[1]) * 60 * 1000;
  const s = text.match(/(\d+)\s*(?:s|sec|seconds?)\b/i);
  if (s) return Number(s[1]) * 1000;
  return 0;
}

export function readBodyLimited(req, limit = 32 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > limit) {
        fail(Object.assign(new Error('request body too large'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (e) => fail(e));
  });
}

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization,Content-Type,x-api-key,anthropic-version,OpenAI-Organization,OpenAI-Project,x-session-id,x-conversation-id,x-capy-session,x-capy-session-id,x-magpie-session,prompt_cache_key',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

export function sendJSON(res, status, obj, extraHeaders = {}) {
  if (res.headersSent) return;
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...CORS_HEADERS,
    ...extraHeaders,
  });
  res.end(body);
}

export function sendHTML(res, status, html, extraHeaders = {}) {
  if (res.headersSent) return;
  const body = Buffer.from(String(html), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

export function writeFileAtomic(file, content, mode = 0o600) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, content, { encoding: 'utf8', mode });
  try {
    fs.chmodSync(tmp, mode);
  } catch {}
  fs.renameSync(tmp, file);
  try {
    fs.chmodSync(file, mode);
  } catch {}
}
