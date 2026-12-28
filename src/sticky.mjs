import crypto from 'node:crypto';
import { cfg } from './config.mjs';
import { store } from './store.mjs';

const bindings = new Map();
const stats = { hits: 0, misses: 0, binds: 0, evictions: 0, expired: 0 };

function settings() {
  const s = store.get().settings || {};
  const ttl = Number(s.stickyTtlMinutes);
  return {
    enabled: s.stickyEnabled !== false,
    ttlMs: (Number.isFinite(ttl) && ttl > 0 ? ttl : 30) * 60 * 1000,
  };
}

function sha(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((p) => (typeof p === 'string' ? p : (p && p.text) || '')).join('');
  }
  return '';
}

export function keyFor({ headers = {}, body = null, keyId = '', model = '' } = {}) {
  if (!settings().enabled) return '';
  const h = headers || {};
  const b = body && typeof body === 'object' ? body : {};
  let raw = '';
  if (typeof b.prompt_cache_key === 'string' && b.prompt_cache_key.trim()) {
    raw = 'pc:' + b.prompt_cache_key.trim();
  } else if (h['x-capy-session']) {
    raw = 'sid:' + String(h['x-capy-session']);
  } else if (h['x-session-id']) {
    raw = 'sid:' + String(h['x-session-id']);
  } else if (h['x-conversation-id']) {
    raw = 'cid:' + String(h['x-conversation-id']);
  } else if (h['x-thread-id']) {
    raw = 'tid:' + String(h['x-thread-id']);
  } else if (b.conversation_id) {
    raw = 'cid:' + String(b.conversation_id);
  } else if (b.session_id) {
    raw = 'sid:' + String(b.session_id);
  } else if (b.metadata && b.metadata.session_id) {
    raw = 'sid:' + String(b.metadata.session_id);
  } else if (Array.isArray(b.messages) && b.messages.length) {
    const sys = b.messages.filter((m) => m && m.role === 'system').map((m) => textOf(m.content)).join('\n');
    const user = b.messages.find((m) => m && m.role === 'user');
    if (!user) return '';
    raw = 'msg:' + sha(sys + '\n' + textOf(user.content));
  } else {
    return '';
  }
  if (raw.length > 180) raw = sha(raw);
  return sha(`${keyId}|${model || ''}|${raw}`);
}

function cleanup(now = Date.now()) {
  for (const [k, v] of bindings) {
    if (!v.expiresAt || v.expiresAt <= now) {
      bindings.delete(k);
      stats.expired++;
    }
  }
}

export function get(key) {
  if (!key) return '';
  const s = settings();
  if (!s.enabled) return '';
  const b = bindings.get(key);
  if (!b) {
    stats.misses++;
    return '';
  }
  if (b.expiresAt <= Date.now()) {
    bindings.delete(key);
    stats.expired++;
    stats.misses++;
    return '';
  }
  stats.hits++;
  b.lastAt = Date.now();
  return b.accountId;
}

export function bind(key, accountId) {
  if (!key || !accountId) return;
  const s = settings();
  if (!s.enabled) return;
  if (bindings.size >= cfg.STICKY_MAX_ENTRIES) {
    let oldestKey = '';
    let oldest = Infinity;
    for (const [k, v] of bindings) {
      if (v.lastAt < oldest) {
        oldest = v.lastAt;
        oldestKey = k;
      }
    }
    if (oldestKey) {
      bindings.delete(oldestKey);
      stats.evictions++;
    }
  }
  bindings.set(key, { accountId, expiresAt: Date.now() + s.ttlMs, lastAt: Date.now() });
  stats.binds++;
}

export function touch(key) {
  if (!key) return;
  const b = bindings.get(key);
  if (!b) return;
  b.expiresAt = Date.now() + settings().ttlMs;
  b.lastAt = Date.now();
}

export function forget(key, accountId) {
  if (!key) return;
  const b = bindings.get(key);
  if (!b) return;
  if (!accountId || b.accountId === accountId) bindings.delete(key);
}

export function clear() {
  bindings.clear();
}

export function forgetAccount(accountId) {
  if (!accountId) return;
  for (const [k, v] of bindings) {
    if (v.accountId === accountId) bindings.delete(k);
  }
}

export function snapshot() {
  cleanup();
  return {
    enabled: settings().enabled,
    ttlMinutes: Math.round(settings().ttlMs / 60000),
    size: bindings.size,
    max: cfg.STICKY_MAX_ENTRIES,
    ...stats,
  };
}
