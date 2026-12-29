import crypto from 'node:crypto';
import { cfg } from './config.mjs';
import { log, today, randomId } from './util.mjs';
import { store } from './store.mjs';
import * as account from './account.mjs';
import * as sticky from './sticky.mjs';

// Live per-account concurrency counter. Kept in memory only: a restart has no
// in-flight requests to account for.
const inFlight = new Map();

export function beginAccountRequest(id) {
  if (!id) return 0;
  const n = (inFlight.get(id) || 0) + 1;
  inFlight.set(id, n);
  return n;
}

export function endAccountRequest(id) {
  if (!id) return 0;
  const n = Math.max(0, (inFlight.get(id) || 0) - 1);
  if (n === 0) inFlight.delete(id);
  else inFlight.set(id, n);
  return n;
}

export function inFlightOf(id) {
  return inFlight.get(id) || 0;
}

function rollDate(acc, t) {
  const s = acc.stats;
  s.date = t;
  s.reqToday = 0;
  s.failToday = 0;
  s.tokensInToday = 0;
  s.tokensOutToday = 0;
  s.creditsToday = 0;
  s.creditCallsToday = 0;
  s.cacheHitToday = 0;
  s.cacheMissToday = 0;
}

export function refreshStatuses() {
  const d = store.get();
  const now = Date.now();
  const t = today();
  let changed = false;
  for (const a of d.accounts) {
    account.normalizeAccount(a);
    if (a.status === 'cooldown' && a.cooldownUntil && now > a.cooldownUntil) {
      a.status = 'active';
      a.cooldownUntil = 0;
      a.lastReason = '';
      changed = true;
      log(`[${a.name}] cooldown ended, back to active`);
    }
    if (a.stats.date !== t) {
      rollDate(a, t);
      changed = true;
    }
  }
  if (changed) store.saveSoon();
  return d;
}

export function listAccounts() {
  return refreshStatuses().accounts.map(account.publicView);
}

export function getById(id) {
  return refreshStatuses().accounts.find((a) => a.id === id) || null;
}

export function getRawAccounts() {
  return refreshStatuses().accounts;
}

export function addAccount(raw, opts = {}) {
  const d = store.get();
  const fresh = account.fromCredential(raw, opts);
  if (!fresh) throw new Error('无法识别的 Capy 账号凭证：缺少 clientJwt / sessionId 或内容不完整');
  const existing = d.accounts.find((a) => {
    account.normalizeAccount(a);
    return account.credentialMatches(a, fresh);
  });
  const now = Date.now();
  if (existing) {
    if (fresh.name && opts.name) existing.name = fresh.name;
    // Refresh only the credentials the caller supplied; never erase a valid apiKey/device.
    for (const k of ['clientJwt', 'sessionId', 'clientId', 'orgId', 'orgIds', 'uid', 'identity', 'email', 'source']) {
      if (fresh[k] !== undefined && fresh[k] !== '' && fresh[k] !== null) {
        if (k === 'orgIds') {
          if (Array.isArray(fresh.orgIds) && fresh.orgIds.length) existing.orgIds = fresh.orgIds;
        } else if (fresh[k]) existing[k] = fresh[k];
      }
    }
    if (fresh.apiKey) {
      existing.apiKey = fresh.apiKey;
      existing.apiKeyId = fresh.apiKeyId || existing.apiKeyId || '';
      existing.apiKeyMintedAt = fresh.apiKeyMintedAt || now;
    }
    if (opts.keepDevice !== false) {
      // device credentials are deliberately retained across re-login
    }
    if (fresh.deviceId) existing.deviceId = fresh.deviceId;
    if (fresh.deviceToken) existing.deviceToken = fresh.deviceToken;
    if (fresh.deviceName) existing.deviceName = fresh.deviceName;
    existing.status = 'active';
    existing.cooldownUntil = 0;
    existing.lastReason = '';
    existing.updatedAt = now;
    if (opts.name) existing.name = String(opts.name).trim() || existing.name;
    store.save();
    return { account: existing, updated: true };
  }
  d.accounts.push(fresh);
  store.save();
  log('account added:', fresh.name);
  return { account: fresh, updated: false };
}

export function removeAccount(id) {
  const d = store.get();
  const i = d.accounts.findIndex((a) => a.id === id);
  if (i < 0) return false;
  const [gone] = d.accounts.splice(i, 1);
  sticky.forgetAccount(gone.id);
  if (d.currentIdx >= d.accounts.length) d.currentIdx = 0;
  store.save();
  log('account removed:', gone.name);
  return true;
}

export function removeAll() {
  const d = store.get();
  const n = d.accounts.length;
  for (const a of d.accounts) sticky.forgetAccount(a.id);
  d.accounts = [];
  d.currentIdx = 0;
  store.save();
  return n;
}

export function renameAccount(id, name) {
  const acc = getById(id);
  if (!acc) return false;
  acc.name = String(name).trim() || acc.name;
  acc.updatedAt = Date.now();
  store.save();
  return true;
}

export function setEnabled(id, enabled) {
  const acc = getById(id);
  if (!acc) return false;
  if (enabled) {
    acc.status = 'active';
    acc.cooldownUntil = 0;
    acc.lastReason = '';
  } else {
    acc.status = 'disabled';
    acc.lastReason = '手动停用';
    sticky.forgetAccount(acc.id);
  }
  acc.updatedAt = Date.now();
  store.save();
  return true;
}

export function fallbackProxyToRotate(acc) {
  if (!acc) return false;
  if (acc.proxyMode === 'rotate') return false;
  acc.proxyMode = 'rotate';
  acc.proxyId = '';
  store.saveSoon();
  log(`[${acc.name}] bound proxy failed, switched to rotate`);
  return true;
}

export function pickAccount(exclude, opts = {}) {
  const d = refreshStatuses();
  const sessionKey = opts.sessionKey || '';
  const notExcluded = (a) => !(exclude && exclude.has(a.id));
  const active = d.accounts.filter((a) => a.status === 'active' && notExcluded(a));
  // A persisted thread binding wins over the in-memory sticky map and the
  // configured strategy, so a Session ID keeps its account/thread across
  // gateway restarts.
  const preferredId = opts.preferredAccountId || '';
  if (active.length > 0) {
    if (preferredId) {
      const preferred = active.find((a) => a.id === preferredId);
      if (preferred) {
        if (sessionKey) {
          sticky.bind(sessionKey, preferred.id);
          sticky.touch(sessionKey);
        }
        return preferred;
      }
    }
    if (sessionKey) {
      const boundId = sticky.get(sessionKey);
      if (boundId) {
        const bound = active.find((a) => a.id === boundId);
        if (bound) {
          sticky.touch(sessionKey);
          return bound;
        }
      }
    }
  } else {
    // Every active account is in cooldown (or excluded): fall back to the one
    // that recovers soonest instead of failing the request outright.
    const cooling = d.accounts
      .filter((a) => a.status === 'cooldown' && notExcluded(a))
      .sort((a, b) => (a.cooldownUntil || 0) - (b.cooldownUntil || 0));
    if (cooling.length === 0) return null;
    const acc = cooling[0];
    log(`all accounts cooling, trying earliest-recovering [${acc.name}]`);
    return acc;
  }
  const concurrency = Math.max(1, Number(cfg.MAX_CONCURRENT_PER_ACCOUNT) || 1);
  const underCap = active.filter((a) => inFlightOf(a.id) < concurrency);
  const pool = underCap.length > 0 ? underCap : active;
  const minLoad = Math.min(...pool.map((a) => inFlightOf(a.id)));
  const tied = pool.filter((a) => inFlightOf(a.id) === minLoad);
  const strategy = d.settings.strategy || 'round_robin';
  let acc;
  if (strategy === 'fill') {
    acc = tied[0];
  } else if (strategy === 'random') {
    acc = tied[crypto.randomInt(tied.length)];
  } else {
    // Round-robin among the least-loaded accounts, scanning from currentIdx
    // in account-list order so ties rotate fairly.
    const n = d.accounts.length;
    let chosenIdx = d.accounts.indexOf(tied[0]);
    for (let step = 0; step < n; step++) {
      const idx = (d.currentIdx + step) % n;
      if (tied.includes(d.accounts[idx])) {
        chosenIdx = idx;
        break;
      }
    }
    acc = d.accounts[chosenIdx] || tied[0];
    d.currentIdx = (chosenIdx + 1) % Math.max(1, n);
    store.saveSoon();
  }
  if (sessionKey) sticky.bind(sessionKey, acc.id);
  return acc;
}

export function markCooldown(acc, reason, ms) {
  if (!acc) return;
  const d = store.get();
  const raw = d.accounts.find((a) => a.id === acc.id) || acc;
  const dur = ms > 0 ? ms : (Number(d.settings.cooldownMinutes) || 60) * 60 * 1000;
  raw.status = 'cooldown';
  raw.cooldownUntil = Date.now() + dur;
  raw.lastReason = reason || '触发上游限流';
  sticky.forgetAccount(raw.id);
  store.save();
  log(`[${raw.name}] cooldown until ${new Date(raw.cooldownUntil).toLocaleString('zh-CN')} — ${raw.lastReason}`);
}

export function markExpired(acc, reason) {
  if (!acc) return;
  const raw = store.get().accounts.find((a) => a.id === acc.id) || acc;
  raw.status = 'expired';
  raw.lastReason = reason || '凭证失效';
  sticky.forgetAccount(raw.id);
  store.save();
}

export function markActive(acc) {
  if (!acc) return;
  const raw = store.get().accounts.find((a) => a.id === acc.id) || acc;
  raw.status = 'active';
  raw.cooldownUntil = 0;
  raw.lastReason = '';
  store.saveSoon();
}

export function recordResult(acc, { success, tokensIn = 0, tokensOut = 0, credits = null, cacheHit = 0, cacheMiss = 0 } = {}) {
  if (!acc) return;
  const raw = store.get().accounts.find((a) => a.id === acc.id) || acc;
  const t = today();
  const s = raw.stats;
  if (s.date !== t) rollDate(raw, t);
  s.reqTotal++;
  s.reqToday++;
  if (!success) {
    s.failTotal++;
    s.failToday++;
  }
  if (tokensIn > 0) {
    s.tokensInTotal += tokensIn;
    s.tokensInToday += tokensIn;
  }
  if (tokensOut > 0) {
    s.tokensOutTotal += tokensOut;
    s.tokensOutToday += tokensOut;
  }
  if (credits !== null && credits !== undefined && Number.isFinite(Number(credits))) {
    const c = Number(credits);
    s.creditsToday += c;
    s.creditsTotal += c;
    s.creditCallsToday++;
    s.creditCallsTotal++;
  }
  if (Number(cacheHit) > 0) {
    s.cacheHitToday += Number(cacheHit);
    s.cacheHitTotal += Number(cacheHit);
  }
  if (Number(cacheMiss) > 0) {
    s.cacheMissToday += Number(cacheMiss);
    s.cacheMissTotal += Number(cacheMiss);
  }
  raw.lastUsed = Date.now();
  if (success && raw.status === 'cooldown') {
    raw.status = 'active';
    raw.cooldownUntil = 0;
    raw.lastReason = '';
  }
  store.saveSoon();
}

export function resetUsage(id, scope) {
  const acc = getById(id);
  if (!acc) return false;
  rollDate(acc, today());
  if (scope === 'all') {
    Object.assign(acc.stats, account.emptyStats());
  }
  store.save();
  return true;
}

export function summary() {
  const d = refreshStatuses();
  const c = { total: d.accounts.length, active: 0, cooldown: 0, expired: 0, disabled: 0 };
  const tk = {
    tokensInToday: 0, tokensOutToday: 0, tokensInTotal: 0, tokensOutTotal: 0,
    creditsToday: 0, creditsTotal: 0, creditCallsToday: 0, creditCallsTotal: 0,
    cacheHitToday: 0, cacheHitTotal: 0, cacheMissToday: 0, cacheMissTotal: 0,
  };
  let reqToday = 0, reqTotal = 0, failToday = 0, nextRecover = 0;
  for (const a of d.accounts) {
    if (c[a.status] !== undefined) c[a.status]++;
    reqToday += a.stats.reqToday;
    reqTotal += a.stats.reqTotal;
    failToday += a.stats.failToday;
    for (const k of Object.keys(tk)) tk[k] += a.stats[k] || 0;
    if (a.status === 'cooldown' && a.cooldownUntil && (!nextRecover || a.cooldownUntil < nextRecover)) {
      nextRecover = a.cooldownUntil;
    }
  }
  return {
    ...c, ...tk, reqToday, reqTotal, failToday, nextRecover,
    tokensToday: tk.tokensInToday + tk.tokensOutToday,
    tokensTotal: tk.tokensInTotal + tk.tokensOutTotal,
    strategy: d.settings.strategy,
  };
}

export function describeStatus() {
  const s = summary();
  if (s.total === 0) return '账号池为空，请在管理后台「添加账号」登录 Capy 或导入账号凭证';
  let msg = `账号池: 共 ${s.total} 个(可用 ${s.active} / 冷却 ${s.cooldown} / 失效 ${s.expired} / 停用 ${s.disabled})`;
  if (s.active === 0 && s.nextRecover) msg += `,最早恢复时间 ${new Date(s.nextRecover).toLocaleString('zh-CN')}`;
  return msg;
}
