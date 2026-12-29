import { cfg } from './config.mjs';
import {
  sendJSON, readBodyLimited, log, formatDuration, maskSecret, today,
} from './util.mjs';
import { store } from './store.mjs';
import * as pool from './account-pool.mjs';
import * as keys from './api-keys.mjs';
import * as account from './account.mjs';
import * as aauth from './admin-auth.mjs';
import * as balance from './capy-service.mjs';
import * as selftest from './selftest.mjs';
import * as usage from './usage.mjs';
import * as reqlog from './reqlog.mjs';
import * as sticky from './sticky.mjs';
import * as proxy from './proxy-pool.mjs';
import * as capy from './capy-service.mjs';
import { getRuntime, invalidateRuntime, FALLBACK_MODELS } from './capy-runtime.mjs';
import { isAuthError } from './capy/domain/errors.mjs';
import * as threadJanitor from './thread-janitor.mjs';

const routes = new Map();

function route(method, path, handler, opts = {}) {
  routes.set(method + ' ' + path, { handler, auth: opts.auth !== false });
}

function ok(res, data) {
  return sendJSON(res, 200, { ok: true, data: data === undefined ? null : data });
}
function fail(res, code, error) {
  return sendJSON(res, code, { ok: false, error });
}

async function body(req) {
  try {
    const buf = await readBodyLimited(req, 8 * 1024 * 1024);
    if (!buf.length) return {};
    return JSON.parse(buf.toString('utf8'));
  } catch {
    return null;
  }
}

function publicKeyRecord(k) {
  const t = k.readonly ? usage.keyTotals(k.id) : null;
  return {
    id: k.id,
    name: k.name,
    key: k.key,
    preview: maskSecret(k.key),
    readonly: !!k.readonly,
    enabled: k.enabled !== false,
    expiresAt: k.expiresAt || 0,
    quotaTokens: k.quotaTokens || 0,
    quotaCredits: k.quotaCredits || 0,
    models: k.models || [],
    uses: k.reqCount || 0,
    usedTokens: t ? t.tokens : (k.usedTokens || 0),
    usedCredits: t ? t.credits : (k.usedCredits || 0),
    usedCacheHit: t ? t.cacheHit : (k.usedCacheHit || 0),
    usedCacheMiss: t ? t.cacheMiss : (k.usedCacheMiss || 0),
    lastUsed: k.lastUsed || 0,
    createdAt: k.createdAt || 0,
  };
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
route('GET', '/admin/api/session', async (req, res) => {
  ok(res, { authed: aauth.isAuthed(req), passwordConfigured: aauth.passwordConfigured() });
}, { auth: false });

route('POST', '/admin/api/login', async (req, res) => {
  if (!aauth.passwordConfigured()) {
    return fail(res, 403, '尚未设置后台密码：请设置环境变量 CAPY2API_ADMIN_PASSWORD 后重启');
  }
  const b = await body(req);
  if (!b || typeof b !== 'object') return fail(res, 400, '请求体不是合法 JSON');
  if (!aauth.verifyPassword(b.password)) return fail(res, 401, '密码错误');
  const token = aauth.createSession();
  sendJSON(res, 200, { ok: true, data: { authed: true } }, { 'Set-Cookie': aauth.loginCookie(token) });
}, { auth: false });

route('POST', '/admin/api/logout', async (req, res) => {
  aauth.destroySession(aauth.sessionToken(req));
  sendJSON(res, 200, { ok: true, data: null }, { 'Set-Cookie': aauth.logoutCookie() });
}, { auth: false });

route('POST', '/admin/api/password', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    aauth.setPassword(b.next);
  } catch (e) {
    return fail(res, 400, e.message);
  }
  sendJSON(res, 200, { ok: true, data: { relogin: true } }, { 'Set-Cookie': aauth.logoutCookie() });
});

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
route('GET', '/admin/api/overview', async (req, res) => {
  const s = pool.summary();
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers.host || `${cfg.HOST}:${cfg.PORT}`);
  const d = store.get();
  const proxies = proxy.summary();
  ok(res, {
    pool: s,
    sticky: sticky.snapshot(),
    proxies,
    keyCount: keys.list().length,
    authDisabled: keys.authDisabled(),
    baseUrl: `${proto}://${host}/v1`,
    port: cfg.PORT,
    host: cfg.HOST,
    dataDir: cfg.DATA_DIR,
    uptimeMs: Math.floor(process.uptime() * 1000),
    nextRecoverText: s.nextRecover ? formatDuration(s.nextRecover - Date.now()) : '',
    accountsWithDevice: d.accounts.filter((a) => a.deviceId && a.deviceToken).length,
    accountsWithApiKey: d.accounts.filter((a) => a.apiKey).length,
    realtime: cfg.REALTIME_ENABLED,
    threadReuse: cfg.THREAD_REUSE,
    machineTools: cfg.MACHINE_TOOLS,
    nativeTools: cfg.NATIVE_TOOLS,
  });
});

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------
route('GET', '/admin/api/accounts', async (req, res) => {
  ok(res, pool.listAccounts().map((a) => {
    const px = a.proxyId ? proxy.get(a.proxyId) : null;
    return Object.assign(a, {
      inFlight: pool.inFlightOf(a.id),
      proxyAddress: px ? proxy.maskUrl(px.url) : '',
      proxyEnabled: px ? px.enabled !== false : false,
      proxyPoolFlag: px ? !!px.pool : false,
    });
  }));
});

route('POST', '/admin/api/accounts/import', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const items = Array.isArray(b.items) ? b.items : [];
  if (items.length === 0) return fail(res, 400, '没有待导入内容');
  const result = { added: 0, updated: 0, failed: [] };
  for (const item of items) {
    const label = item.filename || item.name || '(粘贴内容)';
    let parsed;
    try {
      parsed = typeof item.content === 'string' ? JSON.parse(item.content) : item.content;
    } catch {
      result.failed.push(`${label}: JSON 解析失败`);
      continue;
    }
    for (const one of Array.isArray(parsed) ? parsed : [parsed]) {
      try {
        const r = pool.addAccount(one, { name: item.name });
        invalidateRuntime(r.account.id);
        if (r.updated) result.updated++;
        else result.added++;
      } catch (e) {
        result.failed.push(`${label}: ${e.message}`);
      }
    }
  }
  ok(res, result);
});

route('POST', '/admin/api/accounts/delete', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (!pool.removeAccount(b.id)) return fail(res, 404, '账号不存在');
  invalidateRuntime(b.id);
  usage.forgetAccount(b.id);
  ok(res);
});

route('POST', '/admin/api/accounts/enabled', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(String))] : [];
  if (!ids.length) return fail(res, 400, '没有选中账号');
  const changed = [];
  const skipped = [];
  for (const id of ids) {
    if (pool.setEnabled(id, b.enabled !== false)) changed.push(id);
    else skipped.push(id);
  }
  ok(res, { changed, skipped });
});

route('POST', '/admin/api/accounts/delete-batch', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(String))] : [];
  if (!ids.length) return fail(res, 400, '没有选中账号');
  const removed = [];
  const skipped = [];
  for (const id of ids) {
    if (pool.removeAccount(id)) {
      invalidateRuntime(id);
      usage.forgetAccount(id);
      removed.push(id);
    } else skipped.push(id);
  }
  ok(res, { removed, skipped });
});

route('POST', '/admin/api/accounts/delete-all', async (req, res) => {
  ok(res, { removed: pool.removeAll() });
});

route('POST', '/admin/api/accounts/reset', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (!pool.resetUsage(b.id, b.scope === 'all' ? 'all' : 'today')) return fail(res, 404, '账号不存在');
  ok(res);
});

route('POST', '/admin/api/accounts/reset-batch', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(String))] : [];
  const changed = [];
  const skipped = [];
  for (const id of ids) {
    if (pool.resetUsage(id, b.scope === 'all' ? 'all' : 'today')) changed.push(id);
    else skipped.push(id);
  }
  ok(res, { changed, skipped });
});

route('POST', '/admin/api/accounts/rename', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (!pool.renameAccount(b.id, b.name)) return fail(res, 404, '账号不存在');
  ok(res);
});

route('POST', '/admin/api/accounts/enable', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (!pool.setEnabled(b.id, b.enabled !== false)) return fail(res, 404, '账号不存在');
  ok(res);
});

route('POST', '/admin/api/accounts/refresh', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const acc = await capy.refreshAccountKey(b.id);
    ok(res, { account: account.publicView(acc) });
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('POST', '/admin/api/accounts/refresh-all', async (req, res) => {
  try {
    ok(res, await capy.refreshAllKeys());
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('POST', '/admin/api/accounts/balance', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const acc = pool.getById(b.id);
  if (!acc) return fail(res, 404, '账号不存在');
  const result = await capy.refreshBalance(acc, { force: b.force !== false });
  ok(res, { account: account.publicView(acc), balance: account.balanceView(result) });
});

route('POST', '/admin/api/accounts/balance-all', async (req, res) => {
  const b = await body(req);
  ok(res, await capy.refreshAllBalances({ force: !b || b.force !== false }));
});

route('POST', '/admin/api/accounts/test', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const result = await capy.probeAccount(b.id);
    ok(res, result);
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('POST', '/admin/api/accounts/threads/clear', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (!b.id) return fail(res, 400, '缺少账号 id');
  try {
    ok(res, await threadJanitor.clearAccountThreads(String(b.id)));
  } catch (e) {
    fail(res, e.status || 502, e.message);
  }
});

route('POST', '/admin/api/accounts/threads/clear-all', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    ok(res, await threadJanitor.clearAllThreads({ ids: b.ids }));
  } catch (e) {
    fail(res, e.status || 502, e.message);
  }
});

route('POST', '/admin/api/accounts/device', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const result = await capy.ensureDeviceOnline(b.id);
    ok(res, result);
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('GET', '/admin/api/accounts/export', async (req, res, u) => {
  const id = u.searchParams.get('id');
  if (id) {
    const acc = pool.getById(id);
    if (!acc) return fail(res, 404, '账号不存在');
    return sendJSON(res, 200, account.toExportJson(acc), {
      'Content-Disposition': `attachment; filename="capy-account-${acc.id}.json"`,
    });
  }
  const all = pool.getRawAccounts().map(account.toExportJson);
  sendJSON(res, 200, all, { 'Content-Disposition': 'attachment; filename="capy2api-accounts-export.json"' });
});

// ---------------------------------------------------------------------------
// Add account: password / email code / cookie / local import
// ---------------------------------------------------------------------------
route('POST', '/admin/api/login/password', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const email = String(b.email || b.username || '').trim();
  if (!email || !b.password) return fail(res, 400, '缺少邮箱或密码');
  try {
    const r = await capy.loginWithPassword({ email, password: String(b.password), orgId: b.orgId, name: b.name });
    ok(res, { account: account.publicView(r.account), updated: r.updated });
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('POST', '/admin/api/login/email-code/send', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    ok(res, await capy.sendEmailCode({ email: b.email }));
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('POST', '/admin/api/login/email-code/verify', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const r = await capy.verifyEmailCodeLogin({ loginId: b.loginId, code: b.code, orgId: b.orgId, name: b.name });
    ok(res, { account: account.publicView(r.account), updated: r.updated });
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('POST', '/admin/api/login/cookie', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const r = await capy.loginWithCookie({
      clerkCookie: b.clerkCookie || b.cookie || '',
      sessionCookie: b.sessionCookie || b.sessionId || b.session || '',
      orgId: b.orgId,
      name: b.name,
    });
    ok(res, { account: account.publicView(r.account), updated: r.updated });
  } catch (e) {
    fail(res, 502, e.message);
  }
});

route('POST', '/admin/api/login/local', async (req, res) => {
  const b = await body(req);
  try {
    const r = await capy.importLocalAccount({ name: b && b.name });
    ok(res, { account: account.publicView(r.account), updated: r.updated });
  } catch (e) {
    fail(res, 502, e.message);
  }
});

// ---------------------------------------------------------------------------
// Account detail (models/usage/device)
// ---------------------------------------------------------------------------
route('POST', '/admin/api/accounts/detail', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const acc = pool.getById(b.id);
  if (!acc) return fail(res, 404, '账号不存在');
  try {
    const detail = await capy.accountDetail(acc);
    ok(res, detail);
  } catch (e) {
    fail(res, 502, e.message);
  }
});

// ---------------------------------------------------------------------------
// API keys
// ---------------------------------------------------------------------------
route('GET', '/admin/api/keys', async (req, res) => {
  ok(res, keys.list().map(publicKeyRecord));
});

route('POST', '/admin/api/keys/create', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const r = keys.add(b.key, b.name, b);
    ok(res, { key: publicKeyRecord(r.record), created: r.created });
  } catch (e) {
    fail(res, 400, e.message);
  }
});

route('POST', '/admin/api/keys/delete', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (String(b.id || '').startsWith('env_')) return fail(res, 400, '环境变量提供的 key 不能在后台删除');
  if (!keys.remove(b.id)) return fail(res, 404, 'key 不存在');
  usage.forgetKey(b.id);
  ok(res);
});

route('POST', '/admin/api/keys/rename', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (!keys.rename(b.id, b.name)) return fail(res, 404, 'key 不存在');
  ok(res);
});

route('POST', '/admin/api/keys/update', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (String(b.id || '').startsWith('env_')) return fail(res, 400, '环境变量提供的 key 是只读的');
  const rec = keys.update(b.id, b);
  if (!rec) return fail(res, 404, 'key 不存在');
  ok(res, { key: publicKeyRecord(Object.assign({}, rec, { readonly: false })) });
});

route('POST', '/admin/api/keys/reset-usage', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  if (String(b.id || '').startsWith('env_')) return fail(res, 400, '环境变量提供的 key 是只读的');
  if (!keys.resetUsage(b.id)) return fail(res, 404, 'key 不存在');
  ok(res);
});

// ---------------------------------------------------------------------------
// Proxies
// ---------------------------------------------------------------------------
route('GET', '/admin/api/proxies', async (req, res) => {
  ok(res, { proxies: proxy.listViews(), summary: proxy.summary() });
});

route('POST', '/admin/api/proxies', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const r = proxy.addOne(b.value);
    ok(res, { added: r.added.length, skipped: r.skipped, invalid: r.invalid });
  } catch (e) {
    fail(res, 400, e.message);
  }
});

route('POST', '/admin/api/proxies/bulk', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const values = String(b.text || '').split(/\r?\n/);
  const r = proxy.addMany(values);
  ok(res, { added: r.added.length, skipped: r.skipped, invalid: r.invalid });
});

route('POST', '/admin/api/proxies/enabled', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const r = proxy.setEnabled(Array.isArray(b.ids) ? b.ids : [], b.enabled !== false);
  ok(res, { changed: r.changed, skipped: r.skipped, proxies: proxy.listViews() });
});

route('POST', '/admin/api/proxies/delete', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const r = proxy.remove(Array.isArray(b.ids) ? b.ids : []);
  ok(res, { removed: r.removed, skipped: r.skipped, proxies: proxy.listViews() });
});

route('POST', '/admin/api/proxies/test', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const ids = Array.isArray(b.ids) ? b.ids : [];
  const results = await proxy.testMany(ids);
  ok(res, { results, proxies: proxy.listViews() });
});

route('POST', '/admin/api/accounts/proxy', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const acc = pool.getById(b.id);
  if (!acc) return fail(res, 404, '账号不存在');
  const mode = ['direct', 'auto', 'bind', 'rotate'].includes(b.mode) ? b.mode : 'direct';
  if (mode === 'bind') {
    const px = proxy.get(String(b.proxyId || ''));
    if (!px) return fail(res, 400, '固定代理模式必须选择一个存在的代理');
  }
  acc.proxyMode = mode;
  acc.proxyId = mode === 'bind' ? String(b.proxyId || '') : '';
  acc.updatedAt = Date.now();
  store.save();
  invalidateRuntime(acc.id);
  ok(res);
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
route('GET', '/admin/api/settings', async (req, res) => {
  const s = store.get().settings;
  ok(res, {
    strategy: s.strategy,
    cooldownMinutes: s.cooldownMinutes,
    stickyEnabled: s.stickyEnabled !== false,
    stickyTtlMinutes: Number(s.stickyTtlMinutes) || 30,
    passwordSource: store.get().settings.adminPassword ? 'stored' : cfg.ENV_ADMIN_PASSWORD ? 'env' : 'none',
    env: {
      realtime: cfg.REALTIME_ENABLED,
      threadReuse: cfg.THREAD_REUSE,
      machineTools: cfg.MACHINE_TOOLS,
      nativeTools: cfg.NATIVE_TOOLS,
    },
  });
});

route('POST', '/admin/api/settings', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  const s = store.get().settings;
  if (b.strategy) {
    if (!['round_robin', 'fill', 'random'].includes(b.strategy)) return fail(res, 400, '未知的选号策略');
    s.strategy = b.strategy;
  }
  if (b.cooldownMinutes !== undefined) {
    const n = Number(b.cooldownMinutes);
    if (!Number.isFinite(n) || n < 1 || n > 24 * 60 * 7) return fail(res, 400, '冷却时长需在 1 分钟 ~ 7 天之间');
    s.cooldownMinutes = Math.floor(n);
  }
  if (b.stickyEnabled !== undefined) {
    s.stickyEnabled = !!b.stickyEnabled;
    if (!s.stickyEnabled) sticky.clear();
  }
  if (b.stickyTtlMinutes !== undefined) {
    const n = Number(b.stickyTtlMinutes);
    if (!Number.isFinite(n) || n < 1 || n > 24 * 60) return fail(res, 400, '粘性有效期需在 1 分钟 ~ 24 小时之间');
    s.stickyTtlMinutes = Math.floor(n);
  }
  store.save();
  ok(res, {
    strategy: s.strategy,
    cooldownMinutes: s.cooldownMinutes,
    stickyEnabled: s.stickyEnabled !== false,
    stickyTtlMinutes: Number(s.stickyTtlMinutes) || 30,
  });
});

// ---------------------------------------------------------------------------
// Usage / logs / models / selftest
// ---------------------------------------------------------------------------
route('GET', '/admin/api/usage', async (req, res, u) => {
  const out = usage.summarize(String((u && u.searchParams.get('range')) || 'today'));
  ok(res, out);
});

route('GET', '/admin/api/usage/health', async (req, res) => {
  ok(res, usage.health());
});

route('POST', '/admin/api/usage/rebuild', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    const all = b.days === 'all';
    const days = all ? reqlog.listDays() : (Array.isArray(b.days) && b.days.length ? b.days.map(String) : [reqlog.dayKey()]);
    const from = days[0] || reqlog.dayKey();
    const to = days[days.length - 1] || from;
    const records = reqlog.readRange(from, to);
    const r = usage.rebuildFromRecords(records, all ? { days: 'all' } : { days });
    ok(res, { days: r.days, records: r.records });
  } catch (e) {
    fail(res, 500, '重建失败: ' + e.message);
  }
});

route('GET', '/admin/api/logs/files', async (req, res) => {
  ok(res, { dir: reqlog.DIR, files: reqlog.files() });
});

route('GET', '/admin/api/logs/history', async (req, res, u) => {
  const day = String((u && u.searchParams.get('day')) || reqlog.dayKey());
  const limit = Math.max(1, Math.min(Number((u && u.searchParams.get('limit')) || 500), 5000));
  const records = reqlog.readDay(day);
  ok(res, { day, total: records.length, records: records.slice(-limit).reverse() });
});

route('GET', '/admin/api/logs', async (req, res, u) => {
  const limit = Math.max(1, Math.min(Number(u.searchParams.get('limit')) || 200, 5000));
  const mem = (await import('./logs.mjs')).logs.list(limit);
  const byKey = new Map();
  for (const r of reqlog.readDay(reqlog.dayKey())) {
    const entry = {
      id: 'file-' + (r.reqId || r.ts),
      reqId: r.reqId || '',
      ts: r.ts,
      path: r.path,
      model: r.model || '',
      account: r.accountName || '',
      keyName: r.keyName || '',
      status: r.status,
      ms: r.latencyMs || 0,
      stream: !!r.stream,
      tokensIn: r.tokensIn || 0,
      tokensOut: r.tokensOut || 0,
      credits: r.credits === undefined ? null : r.credits,
      cacheHit: r.cacheHit || 0,
      cacheMiss: r.cacheMiss || 0,
      firstTokenMs: r.firstTokenMs || 0,
      error: r.error || '',
    };
    byKey.set(entry.reqId || `${entry.ts}|${entry.path}|${entry.account}`, entry);
  }
  for (const l of mem) {
    byKey.set(l.reqId || `${l.ts}|${l.path}|${l.account}`, l);
  }
  const merged = [...byKey.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, limit);
  ok(res, merged);
});

route('POST', '/admin/api/logs/clear', async (req, res) => {
  const { logs } = await import('./logs.mjs');
  logs.clear();
  ok(res);
});

route('GET', '/admin/api/models', async (req, res) => {
  try {
    const acc = pool.pickAccount(new Set());
    if (!acc) return fail(res, 400, '账号池为空，请先添加账号');
    const rt = getRuntime(acc);
    let session;
    try { session = await rt.getSession(undefined); } catch {}
    const snapshot = await rt.catalog.load(acc.apiKey, undefined, session);
    ok(res, (snapshot.models || []).map((m) => ({
      id: m.id,
      owned_by: m.vendor || (m.id.split('/')[0] || 'capy'),
      name: m.name,
      context_window: m.context || 0,
      free: m.free === true,
      reasoning_efforts: m.reasoningModes || [],
    })));
  } catch (e) {
    fail(res, 503, `获取模型失败: ${e.message}`);
  }
});

route('GET', '/admin/api/selftest', async (req, res) => {
  ok(res, selftest.defaults());
});

route('POST', '/admin/api/selftest', async (req, res) => {
  const b = await body(req);
  if (!b) return fail(res, 400, '请求体不是合法 JSON');
  try {
    ok(res, await selftest.run(b));
  } catch (e) {
    fail(res, e.status || 500, e.message);
  }
});

export async function handle(req, res, p, u) {
  if (!p.startsWith('/admin/api/')) return false;
  const r = routes.get(req.method + ' ' + p);
  if (!r) {
    fail(res, 404, '未知接口: ' + p);
    return true;
  }
  if (r.auth) {
    if (!aauth.passwordConfigured()) {
      fail(res, 403, '后台未设置密码，已拒绝访问');
      return true;
    }
    if (!aauth.isAuthed(req)) {
      fail(res, 401, '未登录或会话已过期');
      return true;
    }
  }
  try {
    await r.handler(req, res, u);
  } catch (e) {
    log('admin api error:', p, e.stack || e.message);
    if (!res.headersSent) fail(res, 500, e.message);
  }
  return true;
}
