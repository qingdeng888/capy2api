import { cfg } from './config.mjs';
import { store } from './store.mjs';
import { log } from './util.mjs';
import * as proxyPool from './proxy-pool.mjs';
import { createFetchFor } from './net.mjs';
import { CapyAppClient } from './capy/adapters/capy/app-client.mjs';
import { CapyPublicClient } from './capy/adapters/capy/public-client.mjs';
import { createDesktopVersionProbe } from './capy/adapters/capy/client-version.mjs';
import { CapyLoginSources, CapyLoginSources as _LS } from './capy/adapters/capy/browser-login.mjs';
import { combineCookieInputs, resolveCookieCredential } from './capy/adapters/capy/cookie-login.mjs';
import { LoginUseCase } from './capy/application/login.mjs';
import { CapyError, isAuthError, isAccountSuspended } from './capy/domain/errors.mjs';
import { normalizeClientId, newClientId, CAPY_ORIGIN } from './capy/adapters/capy/endpoints.mjs';
import { signInWithPassword, startEmailCode, verifyEmailCode } from './clerk-login.mjs';
import { addAccount, getById, getRawAccounts } from './account-pool.mjs';
import { invalidateRuntime, sessionOfAccount, getRuntime } from './capy-runtime.mjs';
import * as usageMod from './usage.mjs';

export function fetchForAccount(acc) {
  return createFetchFor(proxyPool.forAccount(acc)?.url || '');
}

function appClientFor(fetchImpl) {
  return new CapyAppClient(fetchImpl, undefined, createDesktopVersionProbe({ fetchImpl, onWarn: (m) => log('[capy]', m) }));
}

function buildAccountFromSession(session, extra = {}) {
  const email = session.email || extra.email || '';
  const name = extra.name || session.displayName || session.accountId || email || session.uid || '未命名账号';
  return {
    type: 'capy2api-account',
    name,
    email,
    uid: session.uid || '',
    orgId: session.orgId || '',
    orgIds: session.orgId ? [session.orgId] : [],
    clientJwt: session.clerk?.clientJwt || '',
    sessionId: session.clerk?.sessionId || '',
    clientId: session.clientId || '',
    apiKey: session.accessToken || '',
    apiKeyId: session.apiKeyId || '',
    apiKeyMintedAt: Date.now(),
    source: session.source || extra.source || 'login',
    createdAt: Date.now(),
  };
}

async function completeCredential(credential, opts = {}) {
  const fetchImpl = createFetchFor('');
  const app = appClientFor(fetchImpl);
  const login = new LoginUseCase({ app, sources: new CapyLoginSources(), apiKeyName: cfg.API_KEY_NAME });
  const session = await login.complete(credential, opts.signal);
  session.source = opts.source || credential.source || session.source;
  return { session, fetchImpl };
}

async function finishLoginToAccount(session, opts = {}) {
  const raw = buildAccountFromSession(session, opts);
  const result = addAccount(raw, { name: opts.name });
  const acc = result.account;
  try {
    const rt = getRuntime(acc);
    await rt.ensureAssets();
    await rt.refreshAssets();
  } catch (e) {
    // Login itself succeeded; asset failure should not discard the account.
    log('[capy] post-login asset refresh warning:', e.message);
  }
  invalidateRuntime(acc.id);
  return { account: acc, updated: result.updated };
}

export async function loginWithCookie({ clerkCookie, sessionCookie, orgId, name } = {}) {
  const combined = combineCookieInputs(String(clerkCookie || ''), String(sessionCookie || ''));
  const fetchImpl = createFetchFor('');
  const app = appClientFor(fetchImpl);
  const credential = await resolveCookieCredential(combined, { clerk: app.clerk });
  if (orgId) credential.orgId = String(orgId).trim();
  const { session } = await completeCredential(credential, { source: 'cookie' });
  return finishLoginToAccount(session, { name });
}

export async function loginWithPassword({ email, password, orgId, name } = {}) {
  const fetchImpl = createFetchFor('');
  const credential = await signInWithPassword(fetchImpl, email, password);
  if (orgId) credential.orgId = String(orgId).trim();
  const { session } = await completeCredential(credential, { source: 'password' });
  return finishLoginToAccount(session, { name });
}

const pendingEmailLogins = new Map();

export async function sendEmailCode({ email } = {}) {
  const fetchImpl = createFetchFor('');
  const res = await startEmailCode(fetchImpl, email);
  const id = `el_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  pendingEmailLogins.set(id, { ...res, email: String(email).trim(), createdAt: Date.now() });
  for (const [k, v] of pendingEmailLogins) {
    if (Date.now() - v.createdAt > 10 * 60 * 1000) pendingEmailLogins.delete(k);
  }
  return { loginId: id, status: res.status, factors: res.factors };
}

export async function verifyEmailCodeLogin({ loginId, code, orgId, name } = {}) {
  const pending = pendingEmailLogins.get(String(loginId || ''));
  if (!pending) throw new CapyError('invalid_request', '验证码会话不存在或已过期，请重新发送验证码');
  const fetchImpl = createFetchFor('');
  const res = await verifyEmailCode(fetchImpl, pending.attemptId, pending.clientJwt, code);
  pendingEmailLogins.delete(String(loginId));
  if (orgId) res.orgId = String(orgId).trim();
  const { session } = await completeCredential(res, { source: 'email_code' });
  return finishLoginToAccount(session, { name });
}

export async function importLocalAccount({ name } = {}) {
  const fetchImpl = createFetchFor('');
  const app = appClientFor(fetchImpl);
  const login = new LoginUseCase({ app, sources: new CapyLoginSources(), apiKeyName: cfg.API_KEY_NAME });
  const session = await login.login('local');
  return finishLoginToAccount(session, { name, source: 'local' });
}

// ---------------------------------------------------------------------------
// Session / assets / balance
// ---------------------------------------------------------------------------
export async function ensureAccountReady(acc, signal) {
  const rt = getRuntime(acc);
  await rt.ensureAssets(signal);
  return rt;
}

export async function refreshAccountKey(accId) {
  const acc = getById(accId);
  if (!acc) throw new Error('账号不存在');
  const rt = getRuntime(acc);
  await rt.refreshAssets();
  rt.minimalGate?.unsupported?.clear?.();
  acc.updatedAt = Date.now();
  store.save();
  return acc;
}

export async function refreshAllKeys() {
  const list = getRawAccounts().filter((a) => a.status !== 'disabled');
  const out = { total: list.length, success: 0, failed: [] };
  for (const acc of list) {
    try {
      await refreshAccountKey(acc.id);
      out.success++;
    } catch (e) {
      out.failed.push(`${acc.name || acc.id}: ${e.message}`);
      if (isAuthError(e)) {
        acc.status = 'expired';
        acc.lastReason = e.message;
        store.save();
      }
    }
  }
  return out;
}

export async function refreshBalance(acc, { force = true } = {}) {
  const b = acc.balance;
  if (!force && b && b.at && Date.now() - b.at < 60_000 && !b.error) return b;
  try {
    const rt = await ensureAccountReady(acc);
    const raw = await rt.balance();
    acc.balance = {
      available: raw.remainingDollars === null || raw.remainingDollars === undefined ? null : Number(raw.remainingDollars),
      total: raw.remainingDollars === null || raw.remainingDollars === undefined ? null : Number(raw.remainingDollars),
      currency: raw.currency || 'USD',
      unlimited: raw.unlimited === true,
      periodStart: raw.periodStart || '',
      periodEnd: raw.periodEnd || '',
      at: Date.now(),
      error: '',
    };
  } catch (e) {
    const prev = acc.balance || {};
    acc.balance = Object.assign({}, prev, { at: Date.now(), error: e.message || String(e) });
  }
  acc.updatedAt = Date.now();
  store.saveSoon();
  return acc.balance;
}

export async function refreshAllBalances({ force = true } = {}) {
  const list = getRawAccounts().filter((a) => a.status !== 'disabled');
  const out = { total: list.length, ok: 0, failed: 0 };
  for (const acc of list) {
    const b = await refreshBalance(acc, { force });
    if (b && !b.error) out.ok++;
    else out.failed++;
  }
  store.save();
  return out;
}

export async function probeAccount(accId) {
  const acc = getById(accId);
  if (!acc) throw new Error('账号不存在');
  const started = Date.now();
  try {
    const rt = getRuntime(acc);
    const result = await rt.probe();
    acc.status = 'active';
    acc.cooldownUntil = 0;
    acc.lastReason = '';
    acc.updatedAt = Date.now();
    store.save();
    return {
      ok: true,
      ms: Date.now() - started,
      email: acc.email || '',
      models: result.models?.length || 0,
      accountId: acc.id,
    };
  } catch (e) {
    if (isAccountSuspended(e)) {
      acc.status = 'expired';
      acc.lastReason = 'Capy 账号已被暂停（capy/AccountSuspended）';
    } else if (isAuthError(e)) {
      acc.status = 'expired';
      acc.lastReason = e.message || '登录已失效';
    }
    acc.updatedAt = Date.now();
    store.save();
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Device status / enrollment
// ---------------------------------------------------------------------------
export async function ensureDeviceOnline(accId) {
  const acc = getById(accId);
  if (!acc) throw new Error('账号不存在');
  const rt = getRuntime(acc);
  const started = Date.now();
  const info = await rt.ensureDevice();
  acc.deviceOnline = info.connected === true;
  acc.updatedAt = Date.now();
  store.save();
  return { id: info.id, name: info.name, connected: info.connected, ms: Date.now() - started };
}

export async function deviceStatus(acc) {
  try {
    const rt = getRuntime(acc);
    const session = sessionOfAccount(acc);
    const info = rt.device.peek(session);
    return { id: info.id || acc.deviceId || '', name: info.name || '', connected: info.connected === true };
  } catch {
    return { id: acc.deviceId || '', name: acc.deviceName || '', connected: false };
  }
}

export async function accountDetail(acc) {
  const rt = getRuntime(acc);
  let models = 0;
  let usageWindows = null;
  let usageError = '';
  try {
    let session;
    try { session = sessionOfAccount(acc); } catch {}
    const snapshot = await rt.catalog.load(acc.apiKey, undefined, session);
    models = snapshot.models?.length || 0;
  } catch {}
  try {
    const u = await rt.usage();
    usageWindows = u?.windows || [];
    usageError = u?.error || '';
  } catch (e) {
    usageError = e.message;
  }
  return {
    models,
    usage: { windows: usageWindows, error: usageError },
  };
}

export { CAPY_ORIGIN, CapyError, isAuthError, isAccountSuspended };
