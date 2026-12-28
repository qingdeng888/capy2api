import crypto from 'node:crypto';
import { cfg } from './config.mjs';
import { store } from './store.mjs';
import { safeEqual, randomId, log, maskSecret } from './util.mjs';

export function generateKeyString() {
  return 'sk-capy-' + crypto.randomBytes(24).toString('hex');
}

function normNum(v, min = 0) {
  const n = Number(v);
  return Number.isFinite(n) && n >= min ? n : 0;
}

function normExpires(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v > 1e12 ? Math.floor(v) : Math.floor(v * 1000);
  const t = Date.parse(v);
  return Number.isNaN(t) ? 0 : t;
}

function normModels(v) {
  if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  return [];
}

function normalize(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  rec.enabled = rec.enabled !== false;
  rec.expiresAt = normExpires(rec.expiresAt);
  rec.quotaTokens = normNum(rec.quotaTokens);
  rec.quotaCredits = normNum(rec.quotaCredits);
  rec.models = normModels(rec.models);
  rec.usedTokens = normNum(rec.usedTokens);
  rec.usedCredits = normNum(rec.usedCredits);
  rec.usedCacheHit = normNum(rec.usedCacheHit);
  rec.usedCacheMiss = normNum(rec.usedCacheMiss);
  rec.reqCount = normNum(rec.reqCount);
  rec.lastUsed = normNum(rec.lastUsed);
  return rec;
}

function envKeyRecords() {
  return cfg.ENV_API_KEYS.map((k, i) => normalize({
    id: 'env_' + i,
    key: k,
    name: '环境变量 CAPY2API_API_KEYS',
    readonly: true,
    enabled: true,
    expiresAt: 0,
    quotaTokens: 0,
    quotaCredits: 0,
    models: [],
    createdAt: 0,
    lastUsed: 0,
    reqCount: 0,
    usedTokens: 0,
    usedCredits: 0,
    usedCacheHit: 0,
    usedCacheMiss: 0,
  }));
}

export function list() {
  return [...envKeyRecords(), ...store.get().keys.map((k) => Object.assign({}, normalize(k), { readonly: false }))];
}

export function listByPrefix(prefix) {
  return list().filter((k) => String(k.key).startsWith(prefix));
}

function cleanOptions(opts = {}) {
  const out = {};
  if (opts.name !== undefined) out.name = String(opts.name).trim();
  if (opts.enabled !== undefined) out.enabled = !!opts.enabled;
  if (opts.expiresAt !== undefined) out.expiresAt = normExpires(opts.expiresAt);
  if (opts.quotaTokens !== undefined) out.quotaTokens = normNum(opts.quotaTokens);
  if (opts.quotaCredits !== undefined) out.quotaCredits = normNum(opts.quotaCredits);
  if (opts.models !== undefined) out.models = normModels(opts.models);
  return out;
}

export function add(keyString, name, opts = {}) {
  const d = store.get();
  const key = (keyString || '').trim() || generateKeyString();
  const dup = d.keys.find((k) => k.key === key);
  if (dup) return { record: normalize(dup), created: false };
  if (cfg.ENV_API_KEYS.includes(key)) throw new Error('该 key 已由环境变量提供');
  const extra = cleanOptions(opts);
  const rec = normalize(Object.assign({
    id: randomId('key'),
    key,
    name: (name || extra.name || '').trim() || '未命名',
    enabled: true,
    expiresAt: 0,
    quotaTokens: 0,
    quotaCredits: 0,
    models: [],
    createdAt: Date.now(),
    lastUsed: 0,
    reqCount: 0,
    usedTokens: 0,
    usedCredits: 0,
    usedCacheHit: 0,
    usedCacheMiss: 0,
  }, extra));
  d.keys.push(rec);
  store.save();
  log('API key added:', rec.name);
  return { record: rec, created: true };
}

export function remove(id) {
  const d = store.get();
  const i = d.keys.findIndex((k) => k.id === id);
  if (i < 0) return false;
  d.keys.splice(i, 1);
  store.save();
  return true;
}

export function rename(id, name) {
  const rec = store.get().keys.find((k) => k.id === id);
  if (!rec) return false;
  rec.name = String(name).trim() || rec.name;
  store.save();
  return true;
}

export function update(id, patch = {}) {
  const rec = store.get().keys.find((k) => k.id === id);
  if (!rec) return null;
  const clean = cleanOptions(patch);
  if (clean.name === '') delete clean.name;
  Object.assign(rec, clean);
  normalize(rec);
  store.save();
  return rec;
}

export function resetUsage(id) {
  const rec = store.get().keys.find((k) => k.id === id);
  if (!rec) return false;
  rec.reqCount = 0;
  rec.usedTokens = 0;
  rec.usedCredits = 0;
  rec.usedCacheHit = 0;
  rec.usedCacheMiss = 0;
  rec.lastUsed = 0;
  store.save();
  return true;
}

export function authDisabled() {
  return cfg.ENV_API_KEYS.length === 0 && store.get().keys.length === 0;
}

export function verify(presented) {
  if (authDisabled()) {
    return {
      id: 'noauth', name: '未启用鉴权', key: '', readonly: true, enabled: true,
      models: [], quotaTokens: 0, quotaCredits: 0, usedTokens: 0, usedCredits: 0,
    };
  }
  if (!presented) return null;
  for (const k of cfg.ENV_API_KEYS) {
    if (safeEqual(k, presented)) return envKeyRecords()[cfg.ENV_API_KEYS.indexOf(k)];
  }
  for (const rec of store.get().keys) {
    if (safeEqual(rec.key, presented)) return normalize(rec);
  }
  return null;
}

export function check(rec, { model = '', isModelList = false, skipModelCheck = false } = {}) {
  if (!rec || rec.id === 'noauth' || rec.readonly) return null;
  if (!rec.enabled) {
    return { status: 403, message: '密钥已停用', type: 'permission_error', code: 'key_disabled' };
  }
  if (rec.expiresAt && rec.expiresAt < Date.now()) {
    return { status: 403, message: '密钥已过期', type: 'permission_error', code: 'key_expired' };
  }
  if (rec.quotaTokens > 0 && rec.usedTokens >= rec.quotaTokens) {
    return {
      status: 429,
      message: `密钥 Token 配额已用尽(已用 ${rec.usedTokens} / 上限 ${rec.quotaTokens})`,
      type: 'insufficient_quota',
      code: 'quota_exhausted',
    };
  }
  if (rec.quotaCredits > 0 && rec.usedCredits >= rec.quotaCredits) {
    return {
      status: 429,
      message: `密钥积分额度已用尽(已用 ${rec.usedCredits} / 上限 ${rec.quotaCredits})`,
      type: 'insufficient_quota',
      code: 'credit_quota_exhausted',
    };
  }
  if (!isModelList && !skipModelCheck && rec.models && rec.models.length) {
    if (!model || !rec.models.includes(String(model))) {
      return {
        status: 400,
        message: `模型 ${model || '(未指定)'} 不在密钥白名单内(${rec.models.join(', ')})`,
        type: 'invalid_request_error',
        code: 'model_not_allowed',
      };
    }
  }
  return null;
}

export function recordUse(rec, { tokensIn = 0, tokensOut = 0, credits = null, cacheHit = 0, cacheMiss = 0 } = {}) {
  if (!rec || !rec.id || rec.id === 'noauth' || rec.readonly) return;
  const cur = store.get().keys.find((k) => k.id === rec.id);
  if (!cur) return;
  cur.reqCount = (cur.reqCount || 0) + 1;
  cur.usedTokens = (cur.usedTokens || 0) + (Number(tokensIn) || 0) + (Number(tokensOut) || 0);
  if (credits !== null && credits !== undefined && Number.isFinite(Number(credits))) {
    cur.usedCredits = (cur.usedCredits || 0) + Number(credits);
  }
  cur.usedCacheHit = (cur.usedCacheHit || 0) + (Number(cacheHit) || 0);
  cur.usedCacheMiss = (cur.usedCacheMiss || 0) + (Number(cacheMiss) || 0);
  cur.lastUsed = Date.now();
  store.saveSoon();
}

export function usageView(rec, overrides = {}) {
  const usedTokens = overrides.usedTokens !== undefined ? overrides.usedTokens : (rec.usedTokens || 0);
  const usedCredits = overrides.usedCredits !== undefined ? overrides.usedCredits : (rec.usedCredits || 0);
  const limitTokens = rec.quotaTokens || 0;
  const limitCredits = rec.quotaCredits || 0;
  const remaining = (limit, used) => (limit > 0 ? Math.max(0, Math.round((limit - used) * 1e8) / 1e8) : null);
  return {
    object: 'usage',
    key: {
      name: rec.name,
      preview: maskSecret(rec.key),
      enabled: rec.enabled !== false,
      expired: !!(rec.expiresAt && rec.expiresAt < Date.now()),
      expires_at: rec.expiresAt || 0,
      models: rec.models || [],
    },
    tokens: {
      used: usedTokens,
      limit: limitTokens > 0 ? limitTokens : null,
      remaining: remaining(limitTokens, usedTokens),
    },
    credits: {
      used: Math.round(usedCredits * 1e8) / 1e8,
      limit: limitCredits > 0 ? limitCredits : null,
      remaining: remaining(limitCredits, usedCredits),
    },
    last_used_at: rec.lastUsed || 0,
    data_source: 'panel-recorded',
    snapshot_at: Date.now(),
  };
}

export const keys = {
  list, listByPrefix, add, remove, rename, update, resetUsage,
  verify, check, recordUse, usageView, authDisabled, generateKeyString,
  normalize, cleanOptions,
};
