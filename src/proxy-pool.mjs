import crypto from 'node:crypto';
import { store } from './store.mjs';
import { log } from './util.mjs';

const FAIL_BASE_MS = 15 * 1000;
const FAIL_MAX_MS = 120 * 1000;

function hash(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex');
}

export function stripEntry(raw) {
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return null;
  if (/^(#|;|\/\/)/.test(s)) return null;
  let pool = false;
  if (/^pool\+/i.test(s)) {
    pool = true;
    s = s.slice(5).trim();
  }
  s = s.replace(/\s+(#|;|\/\/).*$/, '').trim();
  if (/#pool$/i.test(s)) {
    pool = true;
    s = s.replace(/#pool$/i, '').trim();
  }
  if (!s) return null;
  if (s === 'direct') return { url: 'direct', pool: false };
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `http://${s}`;
  let u;
  try {
    u = new URL(candidate);
  } catch {
    throw new Error('非法代理地址: ' + s);
  }
  const scheme = u.protocol.replace(':', '').toLowerCase();
  if (!['http', 'https', 'socks5', 'socks5h', 'socks'].includes(scheme)) {
    throw new Error('不支持的代理协议: ' + scheme);
  }
  if (!u.hostname) throw new Error('代理地址缺少主机名: ' + s);
  u.hash = '';
  return { url: u.toString().replace(/\/$/, ''), pool };
}

function makeId(entry) {
  return 'px_' + hash(entry.url + '|' + (entry.pool ? 'pool' : 'static')).slice(0, 12);
}

export function maskUrl(raw) {
  return String(raw || '').replace(/\/$/, '');
}

function normalize(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  if (!rec.id) rec.id = makeId({ url: rec.url, pool: !!rec.pool });
  rec.enabled = rec.enabled !== false;
  rec.pool = !!rec.pool;
  rec.failCount = Number(rec.failCount) || 0;
  rec.cooldownUntil = Number(rec.cooldownUntil) || 0;
  rec.healthy = rec.healthy !== false;
  rec.lastTest = rec.lastTest && typeof rec.lastTest === 'object' ? rec.lastTest : null;
  return rec;
}

export function all() {
  const d = store.get();
  if (!Array.isArray(d.proxies)) d.proxies = [];
  return d.proxies.map(normalize);
}

export function get(id) {
  return all().find((p) => p.id === id) || null;
}

function available(p) {
  if (!p || !p.enabled) return false;
  if (p.pool) return true;
  return !p.cooldownUntil || p.cooldownUntil <= Date.now();
}

function enabledList() {
  return all().filter((p) => p.enabled);
}

export function addMany(values) {
  const d = store.get();
  if (!Array.isArray(d.proxies)) d.proxies = [];
  const added = [];
  const skipped = [];
  const invalid = [];
  for (const raw of values || []) {
    if (String(raw == null ? '' : raw).trim() === '') continue;
    let entry;
    try {
      entry = stripEntry(raw);
    } catch (e) {
      invalid.push({ value: String(raw), error: e.message });
      continue;
    }
    if (!entry) continue;
    if (entry.url === 'direct') {
      skipped.push({ value: 'direct', reason: '直连不需要加入代理池' });
      continue;
    }
    const id = makeId(entry);
    if (d.proxies.some((p) => normalize(p).id === id)) {
      skipped.push({ value: maskUrl(entry.url), reason: '已存在' });
      continue;
    }
    const rec = normalize({
      id,
      url: entry.url,
      pool: entry.pool,
      enabled: true,
      createdAt: Date.now(),
      healthy: true,
      failCount: 0,
      cooldownUntil: 0,
      lastTest: null,
    });
    d.proxies.push(rec);
    added.push(rec);
  }
  if (added.length) store.save();
  return { added, skipped, invalid };
}

export function addOne(value) {
  const r = addMany([value]);
  if (r.invalid.length) throw new Error(r.invalid[0].error);
  return r;
}

export function setEnabled(ids, enabled) {
  const d = store.get();
  const set = new Set(ids || []);
  const changed = [];
  for (const p of d.proxies || []) {
    normalize(p);
    if (!set.has(p.id)) continue;
    p.enabled = !!enabled;
    if (!p.enabled) p.cooldownUntil = 0;
    changed.push(p.id);
  }
  if (changed.length) store.save();
  return { changed, skipped: [...set].filter((id) => !changed.includes(id)) };
}

export function remove(ids) {
  const d = store.get();
  const set = new Set(ids || []);
  const removed = [];
  d.proxies = (d.proxies || []).filter((p) => {
    normalize(p);
    if (set.has(p.id)) {
      removed.push(p.id);
      return false;
    }
    return true;
  });
  const remain = (d.proxies || []).length;
  for (const a of d.accounts || []) {
    if (!remain && a.proxyMode && a.proxyMode !== 'direct') {
      a.proxyMode = 'direct';
      a.proxyId = '';
    } else if (a.proxyMode === 'bind' && set.has(a.proxyId)) {
      a.proxyMode = remain ? 'rotate' : 'direct';
      a.proxyId = '';
    }
  }
  if (removed.length) store.save();
  return { removed, skipped: [...set].filter((id) => !removed.includes(id)) };
}

export function markFailure(p, err) {
  if (!p || p.pool) return;
  const rec = get(p.id);
  if (!rec) return;
  rec.failCount = (Number(rec.failCount) || 0) + 1;
  const delay = Math.min(FAIL_MAX_MS, FAIL_BASE_MS * 2 ** (rec.failCount - 1));
  rec.cooldownUntil = Date.now() + delay;
  rec.healthy = false;
  rec.lastTest = { at: Date.now(), ok: false, error: String(err && err.message ? err.message : err).slice(0, 300) };
  store.saveSoon();
  log(`[proxy] ${maskUrl(rec.url)} failed ${rec.failCount}, cooldown ${Math.round(delay / 1000)}s`);
}

export function markSuccess(p) {
  if (!p) return;
  const rec = get(p.id);
  if (!rec) return;
  if (rec.failCount || rec.cooldownUntil || rec.healthy === false) {
    rec.failCount = 0;
    rec.cooldownUntil = 0;
    rec.healthy = true;
    store.saveSoon();
  }
}

function autoIndex(accountId, n) {
  if (!n) return 0;
  const h = crypto.createHash('sha256').update(String(accountId || '')).digest();
  return h.readUInt32BE(0) % n;
}

let rotateCursor = 0;

/**
 * Pick a proxy for an account. Returns null for direct.
 * Modes:
 *  direct: no proxy
 *  auto: stable per-account assignment, falls back to other usable proxies
 *  bind: pin to proxyId; falls back to rotate when unavailable
 *  rotate: round-robin each call
 */
export function forAccount(acc, exclude) {
  if (!acc) return null;
  const mode = acc.proxyMode || 'direct';
  if (mode === 'direct' || mode === 'none') return null;
  const list = enabledList();
  if (!list.length) {
    throw new Error('代理池没有可用代理(账号代理模式: ' + mode + ')');
  }
  const skip = exclude || new Set();
  const usable = list.filter((p) => available(p) && !skip.has(p.id));
  if (mode === 'bind') {
    const bound = list.find((p) => p.id === acc.proxyId);
    if (bound && !skip.has(bound.id) && available(bound)) return bound;
    acc.proxyMode = 'rotate';
    acc.proxyId = '';
    store.saveSoon();
    log(`[proxy] account ${acc.name || acc.id} bound proxy unavailable, switched to rotate`);
  }
  if (mode === 'rotate') {
    const pool = usable.length ? usable : list;
    return pool[rotateCursor++ % pool.length] || null;
  }
  const base = usable.length ? usable : list;
  if (!base.length) return null;
  const start = autoIndex(acc.id, base.length);
  for (let i = 0; i < base.length; i++) {
    const p = base[(start + i) % base.length];
    if (!skip.has(p.id)) return p;
  }
  return base[0];
}

function bindCounts() {
  const list = enabledList();
  const counts = {};
  for (const a of store.get().accounts || []) {
    const mode = a.proxyMode || 'direct';
    if (mode === 'bind' && a.proxyId) counts[a.proxyId] = (counts[a.proxyId] || 0) + 1;
    else if (mode === 'auto' && list.length) {
      const p = list[autoIndex(a.id, list.length)];
      if (p) counts[p.id] = (counts[p.id] || 0) + 1;
    }
  }
  return counts;
}

export function view(p) {
  const counts = bindCounts();
  return {
    id: p.id,
    address: maskUrl(p.url),
    pool: !!p.pool,
    enabled: p.enabled !== false,
    healthy: p.healthy !== false,
    failCount: p.failCount || 0,
    cooldownUntil: p.cooldownUntil || 0,
    bound: counts[p.id] || 0,
    lastTest: p.lastTest || null,
  };
}

export function listViews() {
  return all().map(view);
}

export function summary() {
  const list = all();
  return {
    total: list.length,
    enabled: list.filter((p) => p.enabled).length,
    healthy: list.filter((p) => p.enabled && p.healthy !== false && available(p)).length,
    pool: list.filter((p) => p.pool).length,
    cooldown: list.filter((p) => !p.pool && p.cooldownUntil > Date.now()).length,
  };
}

/** Test a proxy by reaching Capy's public model list (401/403 still means reachable). */
export async function testOne(p, timeoutMs = 15000) {
  const started = Date.now();
  try {
    const proxyUrl = p.url;
    const { createFetchFor } = await import('./net.mjs');
    const fetchImpl = createFetchFor(proxyUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status = 0;
    try {
      const res = await fetchImpl('https://api.capy.ai/api/v1/models', {
        method: 'GET',
        headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
        signal: controller.signal,
      });
      status = res.status;
      await res.body?.cancel?.().catch(() => {});
    } finally {
      clearTimeout(timer);
    }
    const out = { at: Date.now(), ok: true, ms: Date.now() - started, status, error: '' };
    const rec = get(p.id);
    if (rec) {
      rec.lastTest = out;
      rec.healthy = true;
      if (!rec.pool) {
        rec.failCount = 0;
        rec.cooldownUntil = 0;
      }
      store.saveSoon();
    }
    return out;
  } catch (e) {
    const out = { at: Date.now(), ok: false, ms: Date.now() - started, status: 0, error: e.message || String(e) };
    const rec = get(p.id);
    if (rec) {
      rec.lastTest = out;
      if (!rec.pool) markFailure(rec, e);
      else store.saveSoon();
    }
    return out;
  }
}

export async function testMany(ids, concurrency = 6) {
  const wanted = new Set(ids || []);
  const list = all().filter((p) => wanted.has(p.id));
  const results = {};
  let i = 0;
  async function worker() {
    while (i < list.length) {
      const p = list[i++];
      results[p.id] = await testOne(p);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, list.length)) }, worker));
  return results;
}

