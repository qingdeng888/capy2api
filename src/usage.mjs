import { cfg } from './config.mjs';
import { store } from './store.mjs';
import * as account from './account.mjs';
import { pad2, today } from './util.mjs';
import * as reqlog from './reqlog.mjs';

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function hourKey(d = new Date()) {
  return `${dayKey(d)}T${pad2(d.getHours())}`;
}

function emptyBucket() {
  return {
    req: 0, success: 0, fail: 0,
    tokensIn: 0, tokensOut: 0, credits: 0, creditCalls: 0,
    cacheHit: 0, cacheMiss: 0,
    latencyMs: 0, latencyCalls: 0,
    firstTokenMs: 0, firstTokenCalls: 0,
    genMs: 0, genCalls: 0,
    firstAt: 0, lastAt: 0,
    accounts: {}, models: {}, keys: {},
    accountModels: {}, accountKeys: {},
  };
}

function ensure(map, key) {
  if (!map[key]) map[key] = emptyBucket();
  const b = map[key];
  if (!b.accounts) b.accounts = {};
  if (!b.models) b.models = {};
  if (!b.keys) b.keys = {};
  if (!b.accountModels) b.accountModels = {};
  if (!b.accountKeys) b.accountKeys = {};
  return b;
}

function apply(bucket, values) {
  const { ok, tokensIn = 0, tokensOut = 0, credits = null } = values;
  bucket.req++;
  if (ok) bucket.success++;
  else bucket.fail++;
  if (tokensIn > 0) bucket.tokensIn += tokensIn;
  if (tokensOut > 0) bucket.tokensOut += tokensOut;
  if (credits !== null && credits !== undefined && Number.isFinite(Number(credits))) {
    bucket.credits += Number(credits);
    bucket.creditCalls++;
  }
  bucket.cacheHit = (bucket.cacheHit || 0) + (Number(values.cacheHit) || 0);
  bucket.cacheMiss = (bucket.cacheMiss || 0) + (Number(values.cacheMiss) || 0);
  if (values.latencyMs !== null && values.latencyMs !== undefined && Number.isFinite(Number(values.latencyMs))) {
    bucket.latencyMs = (bucket.latencyMs || 0) + Number(values.latencyMs);
    bucket.latencyCalls = (bucket.latencyCalls || 0) + 1;
  }
  if (values.firstTokenMs !== null && values.firstTokenMs !== undefined && Number(values.firstTokenMs) > 0) {
    bucket.firstTokenMs = (bucket.firstTokenMs || 0) + Number(values.firstTokenMs);
    bucket.firstTokenCalls = (bucket.firstTokenCalls || 0) + 1;
  }
  if (values.genMs !== null && values.genMs !== undefined && Number(values.genMs) > 0) {
    bucket.genMs = (bucket.genMs || 0) + Number(values.genMs);
    bucket.genCalls = (bucket.genCalls || 0) + 1;
  }
  const ts = Number(values.ts) || Date.now();
  if (!bucket.firstAt || ts < bucket.firstAt) bucket.firstAt = ts;
  if (!bucket.lastAt || ts > bucket.lastAt) bucket.lastAt = ts;
}

function bumpGroup(group, id, name, values) {
  if (!id) return;
  if (!group[id]) {
    group[id] = {
      name: name || id,
      req: 0, success: 0, fail: 0,
      tokensIn: 0, tokensOut: 0, credits: 0, creditCalls: 0,
      cacheHit: 0, cacheMiss: 0,
      latencyMs: 0, latencyCalls: 0,
      firstTokenMs: 0, firstTokenCalls: 0,
      genMs: 0, genCalls: 0,
      firstAt: 0, lastAt: 0,
    };
  }
  const g = group[id];
  if (name) g.name = name;
  apply(g, values);
}

let lastPrune = 0;

function prune(force) {
  const now = Date.now();
  if (!force && now - lastPrune < 60 * 60 * 1000) return;
  lastPrune = now;
  const d = store.get();
  const usage = d.usage || (d.usage = { daily: {}, hourly: {} });
  const dayCut = now - cfg.USAGE_RETENTION_DAYS * 86400000;
  for (const k of Object.keys(usage.daily || {})) {
    const t = Date.parse(k + 'T00:00:00');
    if (Number.isNaN(t) || t < dayCut) delete usage.daily[k];
  }
  const hourCut = now - 72 * 3600000;
  for (const k of Object.keys(usage.hourly || {})) {
    const t = parseHour(k);
    if (Number.isNaN(t) || t < hourCut) delete usage.hourly[k];
  }
}

function parseHour(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})$/.exec(key);
  if (!m) return NaN;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), 0, 0, 0).getTime();
}

function ingestInto(usage, e) {
  const ts = Number(e.ts) || Date.now();
  const dt = new Date(ts);
  const dk = dayKey(dt);
  const hk = hourKey(dt);
  if (!usage.daily) usage.daily = {};
  if (!usage.hourly) usage.hourly = {};
  const day = ensure(usage.daily, dk);
  const hour = ensure(usage.hourly, hk);
  const accId = (e.account && e.account.id) || e.accountId || '';
  const accName = (e.account && e.account.name) || e.accountName || '';
  const keyId = (e.keyRec && e.keyRec.id) || e.keyId || '';
  const keyName = (e.keyRec && e.keyRec.name) || e.keyName || '';
  const model = e.model ? String(e.model) : '';
  const values = {
    ok: e.ok !== false,
    tokensIn: Number(e.tokensIn) || 0,
    tokensOut: Number(e.tokensOut) || 0,
    credits: e.credits === null || e.credits === undefined ? null : Number(e.credits),
    cacheHit: Number(e.cacheHit) || 0,
    cacheMiss: Number(e.cacheMiss) || 0,
    latencyMs: Number.isFinite(Number(e.latencyMs)) ? Number(e.latencyMs) : null,
    firstTokenMs: Number.isFinite(Number(e.firstTokenMs)) ? Number(e.firstTokenMs) : null,
    genMs: Number.isFinite(Number(e.genMs)) ? Number(e.genMs) : null,
    ts,
  };
  apply(day, values);
  apply(hour, values);
  if (accId) {
    bumpGroup(day.accounts, accId, accName, values);
    bumpGroup(hour.accounts, accId, accName, values);
    if (model) {
      if (!day.accountModels[accId]) day.accountModels[accId] = {};
      bumpGroup(day.accountModels[accId], model, model, values);
    }
    if (keyId) {
      if (!day.accountKeys[accId]) day.accountKeys[accId] = {};
      bumpGroup(day.accountKeys[accId], keyId, keyName, values);
    }
  }
  if (model) bumpGroup(day.models, model, model, values);
  if (keyId) bumpGroup(day.keys, keyId, keyName, values);
  return { date: dk, hour: hk };
}

export function recordSuccess(e = {}) {
  const d = store.get();
  const usage = d.usage || (d.usage = { daily: {}, hourly: {} });
  const r = ingestInto(usage, Object.assign({}, e, { ok: true }));
  prune();
  store.saveSoon();
  return r;
}

export function recordFailure(e = {}) {
  const d = store.get();
  const usage = d.usage || (d.usage = { daily: {}, hourly: {} });
  const r = ingestInto(usage, Object.assign({}, e, { ok: false, tokensIn: 0, tokensOut: 0, credits: null }));
  prune();
  store.saveSoon();
  return r;
}

function subTotals(bucket, src) {
  for (const k of ['req', 'success', 'fail', 'tokensIn', 'tokensOut', 'credits', 'creditCalls', 'cacheHit', 'cacheMiss', 'latencyMs', 'latencyCalls', 'firstTokenMs', 'firstTokenCalls', 'genMs', 'genCalls']) {
    bucket[k] = Math.max(0, (Number(bucket[k]) || 0) - (Number(src[k]) || 0));
  }
}

function mergeGroup(into, src) {
  for (const k of ['req', 'success', 'fail', 'tokensIn', 'tokensOut', 'credits', 'creditCalls', 'cacheHit', 'cacheMiss', 'latencyMs', 'latencyCalls', 'firstTokenMs', 'firstTokenCalls', 'genMs', 'genCalls']) {
    into[k] = (Number(into[k]) || 0) + (Number(src[k]) || 0);
  }
}

function subGroup(map, id, src) {
  const g = map && map[id];
  if (!g) return;
  for (const k of ['req', 'success', 'fail', 'tokensIn', 'tokensOut', 'credits', 'creditCalls', 'cacheHit', 'cacheMiss', 'latencyMs', 'latencyCalls', 'firstTokenMs', 'firstTokenCalls', 'genMs', 'genCalls']) {
    g[k] = Math.max(0, (Number(g[k]) || 0) - (Number(src[k]) || 0));
  }
  if ((g.req || 0) <= 0) delete map[id];
}

function rebuildFromCross(bucket, groupKey, crossKey) {
  const out = {};
  for (const groups of Object.values(bucket[crossKey] || {})) {
    for (const [id, g] of Object.entries(groups || {})) {
      if (!out[id]) out[id] = { name: g.name || id };
      mergeGroup(out[id], g);
    }
  }
  bucket[groupKey] = out;
}

function bucketEmpty(b) {
  if (!b) return true;
  if ((b.req || 0) > 0) return false;
  return Object.keys(b.accounts || {}).length === 0;
}

function removeAccountFromBucket(bucket, id) {
  const entry = bucket.accounts && bucket.accounts[id];
  if (!entry) return false;
  subTotals(bucket, entry);
  delete bucket.accounts[id];
  const cm = bucket.accountModels && bucket.accountModels[id];
  if (cm) {
    for (const [model, g] of Object.entries(cm)) subGroup(bucket.models, model, g);
  } else {
    rebuildFromCross(bucket, 'models', 'accountModels');
  }
  if (bucket.accountModels) delete bucket.accountModels[id];
  const ck = bucket.accountKeys && bucket.accountKeys[id];
  if (ck) {
    for (const [keyId, g] of Object.entries(ck)) subGroup(bucket.keys, keyId, g);
  } else {
    rebuildFromCross(bucket, 'keys', 'accountKeys');
  }
  if (bucket.accountKeys) delete bucket.accountKeys[id];
  return true;
}

export function forgetAccount(id) {
  if (!id) return false;
  const d = store.get();
  const usage = d.usage || (d.usage = { daily: {}, hourly: {} });
  let changed = false;
  for (const [day, b] of Object.entries(usage.daily || {})) {
    if (removeAccountFromBucket(b, id)) changed = true;
    if (bucketEmpty(b)) {
      delete usage.daily[day];
      for (const hk of Object.keys(usage.hourly || {})) {
        if (hk.startsWith(day + 'T')) delete usage.hourly[hk];
      }
      changed = true;
    }
  }
  for (const [hk, b] of Object.entries(usage.hourly || {})) {
    if (b.accounts && b.accounts[id]) {
      subTotals(b, b.accounts[id]);
      delete b.accounts[id];
      changed = true;
    }
    if (bucketEmpty(b)) {
      delete usage.hourly[hk];
      changed = true;
    }
  }
  if (changed) store.save();
  return changed;
}

export function forgetKey(id) {
  if (!id) return false;
  const d = store.get();
  const usage = d.usage || {};
  let changed = false;
  for (const b of Object.values(usage.daily || {})) {
    if (b.keys && b.keys[id]) {
      delete b.keys[id];
      changed = true;
    }
    for (const group of Object.values(b.accountKeys || {})) {
      if (group && group[id]) {
        delete group[id];
        changed = true;
      }
    }
  }
  if (changed) store.save();
  return changed;
}

export function clearAll() {
  const d = store.get();
  d.usage = { daily: {}, hourly: {} };
  store.save();
}

export function pruneOrphans() {
  const d = store.get();
  const usage = d.usage;
  if (!usage) return false;
  const alive = new Set((d.accounts || []).map((a) => a.id));
  const aliveKeys = new Set((d.keys || []).map((k) => k.id));
  for (let i = 0; i < cfg.ENV_API_KEYS.length; i++) aliveKeys.add('env_' + i);
  let changed = false;
  for (const [day, b] of Object.entries(usage.daily || {})) {
    for (const id of Object.keys(b.accounts || {})) {
      if (!alive.has(id) && removeAccountFromBucket(b, id)) changed = true;
    }
    for (const kid of Object.keys(b.keys || {})) {
      if (kid !== 'noauth' && kid !== 'env' && !aliveKeys.has(kid)) {
        delete b.keys[kid];
        changed = true;
      }
    }
    for (const group of Object.values(b.accountKeys || {})) {
      for (const kid of Object.keys(group || {})) {
        if (kid !== 'noauth' && kid !== 'env' && !aliveKeys.has(kid)) {
          delete group[kid];
          changed = true;
        }
      }
    }
    if (bucketEmpty(b)) {
      delete usage.daily[day];
      for (const hk of Object.keys(usage.hourly || {})) {
        if (hk.startsWith(day + 'T')) delete usage.hourly[hk];
      }
      changed = true;
    }
  }
  for (const [hk, b] of Object.entries(usage.hourly || {})) {
    for (const id of Object.keys(b.accounts || {})) {
      if (!alive.has(id)) {
        subTotals(b, b.accounts[id]);
        delete b.accounts[id];
        changed = true;
      }
    }
    if (bucketEmpty(b)) {
      delete usage.hourly[hk];
      changed = true;
    }
  }
  if (changed) store.saveSoon();
  return changed;
}

export function keyTotals(id) {
  const out = { requests: 0, tokensIn: 0, tokensOut: 0, tokens: 0, credits: 0, cacheHit: 0, cacheMiss: 0 };
  const daily = (store.get().usage || {}).daily || {};
  const ids = [id];
  if (String(id).startsWith('env_')) ids.push('env');
  for (const b of Object.values(daily)) {
    for (const kid of ids) {
      const g = b && b.keys && b.keys[kid];
      if (!g) continue;
      out.requests += g.req || 0;
      out.tokensIn += g.tokensIn || 0;
      out.tokensOut += g.tokensOut || 0;
      out.credits += g.credits || 0;
      out.cacheHit += g.cacheHit || 0;
      out.cacheMiss += g.cacheMiss || 0;
    }
  }
  out.tokens = out.tokensIn + out.tokensOut;
  out.credits = Math.round(out.credits * 1e8) / 1e8;
  return out;
}

function addTotals(into, b) {
  into.requests += b.req || 0;
  into.success += b.success || 0;
  into.fail += b.fail || 0;
  into.tokensIn += b.tokensIn || 0;
  into.tokensOut += b.tokensOut || 0;
  into.credits += b.credits || 0;
  into.creditCalls += b.creditCalls || 0;
  into.cacheHit += b.cacheHit || 0;
  into.cacheMiss += b.cacheMiss || 0;
  into.latencyMs += b.latencyMs || 0;
  into.latencyCalls += b.latencyCalls || 0;
  into.firstTokenMs += b.firstTokenMs || 0;
  into.firstTokenCalls += b.firstTokenCalls || 0;
  into.genMs += b.genMs || 0;
  into.genCalls += b.genCalls || 0;
}

function emptyTotals() {
  return {
    requests: 0, success: 0, fail: 0,
    tokensIn: 0, tokensOut: 0, tokens: 0,
    credits: 0, creditCalls: 0,
    cacheHit: 0, cacheMiss: 0,
    latencyMs: 0, latencyCalls: 0,
    firstTokenMs: 0, firstTokenCalls: 0,
    genMs: 0, genCalls: 0,
  };
}

function shiftDay(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + delta));
}

function dayList(endKey, count) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) out.push(shiftDay(endKey, -i));
  return out;
}

export function summarize(range = 'today') {
  pruneOrphans();
  const d = store.get();
  const usage = d.usage || { daily: {}, hourly: {} };
  const daily = usage.daily || {};
  const hourly = usage.hourly || {};
  const end = today();
  const known = ['today', '7d', '30d', '90d', 'all'];
  if (!known.includes(range)) range = 'today';
  let dayKeys;
  if (range === 'today') dayKeys = [end];
  else if (range === 'all') {
    dayKeys = Object.keys(daily).filter((k) => daily[k]).sort();
    if (!dayKeys.length) dayKeys = [end];
  } else {
    dayKeys = dayList(end, Number(range.slice(0, -1)));
  }
  const totals = emptyTotals();
  const accMap = new Map();
  const modelMap = new Map();
  const keyMap = new Map();
  for (const k of dayKeys) {
    const b = daily[k];
    if (!b) continue;
    addTotals(totals, b);
    for (const [id, g] of Object.entries(b.accounts || {})) {
      if (!accMap.has(id)) accMap.set(id, { id, name: g.name || id, requests: 0, success: 0, fail: 0, tokensIn: 0, tokensOut: 0, credits: 0, creditCalls: 0, cacheHit: 0, cacheMiss: 0, latencyMs: 0, latencyCalls: 0, firstTokenMs: 0, firstTokenCalls: 0, genMs: 0, genCalls: 0 });
      addTotals(accMap.get(id), g);
    }
    for (const [id, g] of Object.entries(b.models || {})) {
      if (!modelMap.has(id)) modelMap.set(id, { model: id, name: g.name || id, requests: 0, success: 0, fail: 0, tokensIn: 0, tokensOut: 0, credits: 0, creditCalls: 0, cacheHit: 0, cacheMiss: 0, latencyMs: 0, latencyCalls: 0, firstTokenMs: 0, firstTokenCalls: 0, genMs: 0, genCalls: 0 });
      addTotals(modelMap.get(id), g);
    }
    for (const [id, g] of Object.entries(b.keys || {})) {
      const kid = id === 'env' ? 'env_0' : id;
      if (!keyMap.has(kid)) keyMap.set(kid, { id: kid, name: g.name || kid, requests: 0, success: 0, fail: 0, tokensIn: 0, tokensOut: 0, credits: 0, creditCalls: 0, cacheHit: 0, cacheMiss: 0, latencyMs: 0, latencyCalls: 0, firstTokenMs: 0, firstTokenCalls: 0, genMs: 0, genCalls: 0 });
      addTotals(keyMap.get(kid), g);
    }
  }
  const accounts = d.accounts || [];
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const byAccount = [...accMap.values()].map((row) => {
    const acc = byId.get(row.id);
    return Object.assign(row, {
      name: acc ? acc.name : row.name,
      status: acc ? acc.status : 'deleted',
      balance: acc ? account.balanceView(acc.balance) : null,
      lifetime: acc ? {
        requests: acc.stats.reqTotal || 0,
        tokensIn: acc.stats.tokensInTotal || 0,
        tokensOut: acc.stats.tokensOutTotal || 0,
        credits: acc.stats.creditsTotal || 0,
        creditCalls: acc.stats.creditCallsTotal || 0,
      } : null,
    });
  });
  const seen = new Set(byAccount.map((r) => r.id));
  for (const acc of accounts) {
    if (seen.has(acc.id)) continue;
    byAccount.push({
      id: acc.id, name: acc.name, status: acc.status,
      requests: 0, success: 0, fail: 0, tokensIn: 0, tokensOut: 0,
      credits: 0, creditCalls: 0, cacheHit: 0, cacheMiss: 0,
      latencyMs: 0, latencyCalls: 0, firstTokenMs: 0, firstTokenCalls: 0,
      genMs: 0, genCalls: 0,
      balance: account.balanceView(acc.balance),
      lifetime: {
        requests: acc.stats.reqTotal || 0,
        tokensIn: acc.stats.tokensInTotal || 0,
        tokensOut: acc.stats.tokensOutTotal || 0,
        credits: acc.stats.creditsTotal || 0,
        creditCalls: acc.stats.creditCallsTotal || 0,
      },
    });
  }
  let series;
  if (range === 'today') {
    series = [];
    for (let h = 0; h < 24; h++) {
      const k = `${end}T${pad2(h)}`;
      const b = hourly[k] || null;
      series.push({
        key: k, label: `${pad2(h)}:00`,
        requests: b ? b.req : 0, success: b ? b.success : 0, fail: b ? b.fail : 0,
        tokensIn: b ? b.tokensIn : 0, tokensOut: b ? b.tokensOut : 0, credits: b ? b.credits : 0,
      });
    }
  } else {
    let keys = dayKeys;
    if (range === 'all') {
      keys = dayKeys.length ? dayList(end, Math.max(1, Math.round((Date.parse(end) - Date.parse(dayKeys[0])) / 86400000) + 1)) : [end];
    }
    series = keys.map((k) => {
      const b = daily[k] || null;
      return {
        key: k, label: k.slice(5),
        requests: b ? b.req : 0, success: b ? b.success : 0, fail: b ? b.fail : 0,
        tokensIn: b ? b.tokensIn : 0, tokensOut: b ? b.tokensOut : 0, credits: b ? b.credits : 0,
      };
    });
  }
  const round8 = (n) => Math.round((Number(n) || 0) * 1e8) / 1e8;
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  function derive(r) {
    r.tokens = r.tokensIn + r.tokensOut;
    r.credits = round8(r.credits);
    r.cacheHitRate = (r.cacheHit + r.cacheMiss) > 0 ? r.cacheHit / (r.cacheHit + r.cacheMiss) : null;
    r.avgFirstTokenMs = r.firstTokenCalls > 0 ? Math.round(r.firstTokenMs / r.firstTokenCalls) : null;
    r.avgLatencyMs = r.latencyCalls > 0 ? Math.round(r.latencyMs / r.latencyCalls) : null;
    r.tokensPerSec = r.genMs > 0 ? round2(r.tokensOut / (r.genMs / 1000)) : null;
  }
  derive(totals);
  totals.share = 1;
  for (const p of series) p.credits = round8(p.credits);
  const byModel = [...modelMap.values()].sort((a, b) => b.credits - a.credits || (b.tokensIn + b.tokensOut) - (a.tokensIn + a.tokensOut));
  const byKey = [...keyMap.values()].sort((a, b) => b.credits - a.credits || b.requests - a.requests);
  byAccount.sort((a, b) => b.credits - a.credits || b.tokens - a.tokens || b.requests - a.requests);
  for (const rows of [byAccount, byModel, byKey]) {
    for (const r of rows) {
      derive(r);
      r.share = totals.credits > 0 ? r.credits / totals.credits : 0;
    }
  }
  const lifetime = accounts.reduce((o, a) => {
    o.requests += a.stats.reqTotal || 0;
    o.tokensIn += a.stats.tokensInTotal || 0;
    o.tokensOut += a.stats.tokensOutTotal || 0;
    o.credits += a.stats.creditsTotal || 0;
    o.creditCalls += a.stats.creditCallsTotal || 0;
    return o;
  }, { requests: 0, tokensIn: 0, tokensOut: 0, credits: 0, creditCalls: 0 });
  lifetime.credits = Math.round(lifetime.credits * 1e8) / 1e8;
  lifetime.tokens = lifetime.tokensIn + lifetime.tokensOut;
  return {
    range,
    from: dayKeys[0] || end,
    to: end,
    generatedAt: Date.now(),
    granularity: range === 'today' ? 'hour' : 'day',
    retentionDays: cfg.USAGE_RETENTION_DAYS,
    totals,
    series,
    byAccount,
    byModel,
    byKey,
    lifetime,
    creditSupported: totals.creditCalls > 0 || lifetime.creditCalls > 0,
    cacheSupported: totals.cacheHit + totals.cacheMiss > 0,
  };
}

export function rebuildFromRecords(records, opts = {}) {
  const d = store.get();
  if (!d.usage) d.usage = { daily: {}, hourly: {} };
  const alive = new Set((d.accounts || []).map((a) => a.id));
  const aliveKeys = new Set((d.keys || []).map((k) => k.id));
  aliveKeys.add('env');
  for (let i = 0; i < cfg.ENV_API_KEYS.length; i++) aliveKeys.add('env_' + i);
  const list = (records || []).filter((r) => {
    if (!r || !r.ts) return false;
    if (r.countUsage === false) return false;
    if (r.accountId && !alive.has(r.accountId)) return false;
    return true;
  });
  const days = new Set(list.map((r) => dayKey(new Date(Number(r.ts)))));
  const target = opts.days === 'all' ? new Set([...days]) : new Set(opts.days && opts.days.length ? opts.days : [...days]);
  for (const day of target) {
    delete d.usage.daily[day];
    for (const hk of Object.keys(d.usage.hourly || {})) {
      if (hk.startsWith(day + 'T')) delete d.usage.hourly[hk];
    }
  }
  for (const r of list) {
    if (!target.has(dayKey(new Date(Number(r.ts))))) continue;
    const rec = r.keyId && !aliveKeys.has(r.keyId) ? Object.assign({}, r, { keyId: '', keyName: '' }) : r;
    ingestInto(d.usage, rec);
  }
  store.save();
  return { days: [...target].sort(), records: list.length };
}

export function health() {
  const day = today();
  const d = store.get();
  const usage = d.usage || {};
  const b = (usage.daily || {})[day] || null;
  const alive = new Set((d.accounts || []).map((a) => a.id));
  const records = reqlog.readDay(day);
  const since = (b && b.firstAt) || 0;
  const relevant = records.filter((r) =>
    r.countUsage !== false &&
    (!r.accountId || alive.has(r.accountId)) &&
    (!since || (Number(r.ts) || 0) >= since - 1000));
  const log = { requests: 0, tokensIn: 0, tokensOut: 0, credits: 0, cacheHit: 0, cacheMiss: 0 };
  for (const r of relevant) {
    log.requests++;
    log.tokensIn += Number(r.tokensIn) || 0;
    log.tokensOut += Number(r.tokensOut) || 0;
    if (r.credits !== null && r.credits !== undefined) log.credits += Number(r.credits) || 0;
    log.cacheHit += Number(r.cacheHit) || 0;
    log.cacheMiss += Number(r.cacheMiss) || 0;
  }
  const u = b ? {
    requests: b.req || 0, tokensIn: b.tokensIn || 0, tokensOut: b.tokensOut || 0,
    credits: b.credits || 0, cacheHit: b.cacheHit || 0, cacheMiss: b.cacheMiss || 0,
  } : { requests: 0, tokensIn: 0, tokensOut: 0, credits: 0, cacheHit: 0, cacheMiss: 0 };
  const diff = {
    requests: log.requests - u.requests,
    tokensIn: log.tokensIn - u.tokensIn,
    tokensOut: log.tokensOut - u.tokensOut,
    credits: Math.round((log.credits - u.credits) * 1e8) / 1e8,
    cacheHit: log.cacheHit - u.cacheHit,
    cacheMiss: log.cacheMiss - u.cacheMiss,
  };
  const ok = diff.requests === 0 && diff.tokensIn === 0 && diff.tokensOut === 0 &&
    Math.abs(diff.credits) < 1e6 && diff.cacheHit === 0 && diff.cacheMiss === 0;
  return {
    ok, day, firstAt: since, coverage: since > 0 || relevant.length > 0,
    logFile: reqlog.DIR + '/requests-' + day + '.jsonl',
    logs: log, usage: u, diff,
    note: relevant.length === 0 ? '今日暂无落盘请求日志(功能启用前的调用不在自检范围)' : '',
  };
}

export const usage = {
  dayKey, hourKey, recordSuccess, recordFailure, summarize, summary: summarize, prune,
  forgetAccount, forgetKey, clearAll, pruneOrphans, rebuildFromRecords, health, keyTotals,
  emptyBucket,
};
