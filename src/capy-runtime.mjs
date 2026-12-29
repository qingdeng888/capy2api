import path from 'node:path';
import { cfg } from './config.mjs';
import { store } from './store.mjs';
import { log } from './util.mjs';
import * as proxyPool from './proxy-pool.mjs';
import { createFetchFor, createWebSocketFor } from './net.mjs';
import { CapyAppClient } from './capy/adapters/capy/app-client.mjs';
import { CapyPublicClient } from './capy/adapters/capy/public-client.mjs';
import { RealtimeClient } from './capy/adapters/capy/realtime-client.mjs';
import { HeadlessDeviceRuntime, FileSecretStore } from './capy/adapters/capy/device-tunnel.mjs';
import { FileConversationStore } from './capy/adapters/capy/conversation-store.mjs';
import { createDesktopVersionProbe } from './capy/adapters/capy/client-version.mjs';
import { combineCookieInputs, resolveCookieCredential } from './capy/adapters/capy/cookie-login.mjs';
import { CapyLoginSources } from './capy/adapters/capy/browser-login.mjs';
import { STATIC_CATALOG } from './capy/adapters/capy/static-catalog.mjs';
import { EXTRA_FREE_MODELS } from './capy/domain/model.mjs';
import { CapyError, isAuthError, isAccountSuspended } from './capy/domain/errors.mjs';
import { sessionOfAuth } from './capy/adapters/host/magpie-auth.mjs';
import { normalizeClientId, newClientId, deriveClientId } from './capy/adapters/capy/endpoints.mjs';
import { normalizeWorkspace } from './capy/domain/workspace.mjs';
import { ChatUseCase } from './capy/application/chat.mjs';
import { CatalogUseCase } from './capy/application/catalog.mjs';
import { ConversationRegistry } from './capy/application/conversation.mjs';
import { DeviceUseCase } from './capy/application/device.mjs';
import { LoginUseCase } from './capy/application/login.mjs';
import { MinimalVariantGate } from './capy/application/minimal-gate.mjs';
import { NativeToolGuard } from './capy/application/native-tool-guard.mjs';
import { PromptToolBridge } from './capy/application/tools.mjs';
import { ToolBridgeHub } from './capy/application/tool-bridge.mjs';
import { UsageUseCase } from './capy/application/usage.mjs';
import { WorkspaceResolver } from './capy/application/workspace-target.mjs';
import { MemoryCache } from './capy/adapters/platform/memory-cache.mjs';
import { SystemClock } from './capy/adapters/platform/system-clock.mjs';
import { SystemIds } from './capy/adapters/platform/ulid.mjs';
import { ConsoleLogger } from './capy/adapters/platform/console-logger.mjs';
import { createHash, randomInt } from 'node:crypto';

const clock = new SystemClock();
const ids = new SystemIds();
const cache = new MemoryCache(() => clock.now());
const logger = new ConsoleLogger('capy2api');
const nativeToolGuard = new NativeToolGuard();
const toolBridge = new ToolBridgeHub();
const conversations = new ConversationRegistry({
  ttlMs: cfg.THREAD_TTL_MS,
  max: cfg.THREAD_MAX,
  now: () => clock.now(),
  store: cfg.THREAD_PERSIST ? new FileConversationStore({ dir: cfg.THREADS_DIR, onWarn: (m) => logger.warn(m) }) : undefined,
  onWarn: (m) => logger.warn(m),
});
const deviceStore = new FileSecretStore(path.join(cfg.DATA_DIR, 'devices'), { onWarn: (m) => logger.warn(m) });
const workspace = normalizeWorkspace(cfg.WORKSPACE || undefined);

const FALLBACK_MODELS = [...STATIC_CATALOG, ...EXTRA_FREE_MODELS];
const runtimes = new Map();

function proxyFetchForAccount(acc) {
  const direct = createFetchFor('');
  return async function dynamicFetch(input, init = {}) {
    let proxy;
    try {
      proxy = proxyPool.forAccount(acc);
    } catch (e) {
      throw new CapyError('upstream_unavailable', e.message);
    }
    const proxyUrl = proxy ? proxy.url : '';
    const fetchImpl = createFetchFor(proxyUrl);
    try {
      const res = await fetchImpl(input, init);
      if (proxy) proxyPool.markSuccess(proxy);
      return res;
    } catch (error) {
      if (proxy) {
        proxyPool.markFailure(proxy, error);
        const mode = acc.proxyMode || 'direct';
        // Only auto/rotate fail over to another proxy. A bound proxy keeps its
        // binding and fails instead of silently changing egress.
        if (mode === 'auto' || mode === 'rotate') {
          const exclude = new Set([proxy.id]);
          let second = null;
          try {
            second = proxyPool.forAccount(acc, exclude);
          } catch {}
          if (second && second.url !== proxyUrl) {
            const fetch2 = createFetchFor(second.url);
            try {
              const res2 = await fetch2(input, init);
              proxyPool.markSuccess(second);
              return res2;
            } catch (e2) {
              proxyPool.markFailure(second, e2);
            }
          }
        }
      }
      throw error;
    }
  };
}

function proxyWebSocketForAccount(acc) {
  // Capy modules call `new WebSocketImpl(url, options)`. A plain constructor
  // returning an object is valid with `new`, so we can pick the underlying
  // implementation per account (direct or proxied) without leaking a socket.
  return function DynamicProxyWebSocket(address, options) {
    let proxy;
    try {
      proxy = proxyPool.forAccount(acc);
    } catch (e) {
      throw new Error(`Capy WebSocket 代理选择失败: ${e.message}`);
    }
    const Impl = createWebSocketFor(proxy ? proxy.url : '');
    const ws = new Impl(address, options);
    try {
      ws.binaryType = 'arraybuffer';
    } catch {}
    return ws;
  };
}

function buildSession(acc) {
  const metadata = {
    name: acc.name,
    orgId: acc.orgId,
    clientId: acc.clientId,
    userId: acc.uid,
    source: acc.source || 'manual',
    ...(acc.apiKeyId ? { keyId: acc.apiKeyId } : {}),
  };
  const auth = {
    access: acc.apiKey || '',
    refresh: JSON.stringify({
      v: 1,
      clientJwt: acc.clientJwt,
      sessionId: acc.sessionId,
      orgId: acc.orgId,
      userId: acc.uid,
      clientId: acc.clientId,
    }),
    uid: acc.uid,
    accountId: acc.name || acc.uid,
    metadata,
  };
  return { auth, metadata };
}

export function sessionOfAccount(acc) {
  const { auth } = buildSession(acc);
  return sessionOfAuth(auth);
}

export function credentialToAccount(credential, opts = {}) {
  // Build an auth record shape that sessionOfAuth can read, then persist fields.
  return {
    name: opts.name || credential.accountId || credential.email || credential.uid || '未命名账号',
    email: credential.email || '',
    uid: credential.uid || '',
    orgId: credential.orgId || '',
    orgIds: credential.orgId ? [credential.orgId] : [],
    clientJwt: credential.clerk?.clientJwt || '',
    sessionId: credential.clerk?.sessionId || '',
    clientId: credential.clientId || '',
    apiKey: credential.accessToken || '',
    apiKeyId: credential.apiKeyId || '',
    apiKeyMintedAt: Date.now(),
    source: credential.source || 'login',
  };
}

function accountLogger(acc) {
  return {
    event(name, fields) {
      logger.event(name, { account: acc.name, ...(fields || {}) });
    },
    warn(message, fields) {
      logger.warn(message, { account: acc.name, ...(fields || {}) });
    },
  };
}

export function createRuntime(acc) {
  const fetchImpl = proxyFetchForAccount(acc);
  const app = new CapyAppClient(fetchImpl, undefined, createDesktopVersionProbe({ fetchImpl, onWarn: (m) => logger.warn(m) }));
  const publicApi = new CapyPublicClient(fetchImpl);
  const WebSocketImpl = proxyWebSocketForAccount(acc);
  const realtime = cfg.REALTIME_ENABLED ? new RealtimeClient({ WebSocketImpl }) : undefined;
  const deviceName = acc.deviceName || cfg.DEVICE_NAME || randomDeviceName();
  if (!acc.deviceName && deviceName) {
    acc.deviceName = deviceName;
    store.saveSoon();
  }
  const runtimeDevice = new HeadlessDeviceRuntime({
    app,
    store: deviceStore,
    clock,
    logger: accountLogger(acc),
    workspace,
    nativeToolGuard,
    toolBridge,
    WebSocketImpl,
    deviceName,
    worktreeBase: cfg.WORKTREE_DIR,
    env: { ...process.env, CAPY2API_MACHINE_TOOLS: cfg.MACHINE_TOOLS },
  });
  const device = new DeviceUseCase(runtimeDevice);
  const login = new LoginUseCase({ app, sources: new CapyLoginSources(accountLogger(acc)) });
  const catalog = new CatalogUseCase({
    publicPort: publicApi,
    appPort: app,
    getJwt: (s, signal) => chat.sessionJwt(s, signal),
    fallback: FALLBACK_MODELS,
    toolsEnabled: true,
    cache,
    logger,
  });
  const usageCase = new UsageUseCase({ publicApi, cache });
  const tools = new PromptToolBridge();
  const workspaceResolver = new WorkspaceResolver({ app, clock });
  const minimalGate = new MinimalVariantGate(cfg.PROMPT_VARIANT !== 'minimal');
  const chat = new ChatUseCase({
    app,
    publicApi,
    device,
    ids,
    clock,
    logger,
    tools,
    toolsEnabled: true,
    nativeToolsEnabled: cfg.NATIVE_TOOLS,
    nativeToolGuard,
    toolBridge,
    realtime,
    conversations,
    reuseEnabled: cfg.THREAD_REUSE,
    projectId: cfg.PROJECT_ID || '',
    deviceId: cfg.DEVICE_ID || '',
    workspace,
    workspaceResolver,
  });

  let clerk = {
    clientJwt: acc.clientJwt,
    sessionId: acc.sessionId,
  };
  const rawSessionJwt = app.sessionJwt.bind(app);
  const origSessionJwt = async (passedClerk, signal) => {
    try {
      const jwt = await rawSessionJwt(passedClerk, signal);
      acc.sessionOk = true;
      acc.sessionError = '';
      acc.sessionCheckedAt = Date.now();
      store.saveSoon();
      return jwt;
    } catch (error) {
      acc.sessionOk = false;
      acc.sessionError = String(error?.message || error).slice(0, 200);
      acc.sessionCheckedAt = Date.now();
      store.saveSoon();
      throw error;
    }
  };
  app.sessionJwt = async (passedClerk, signal) => {
    const c = passedClerk && passedClerk.clientJwt ? passedClerk : clerk;
    const jwt = await origSessionJwt(c, signal);
    if (c.clientJwt && c.clientJwt !== acc.clientJwt) {
      acc.clientJwt = c.clientJwt;
      acc.updatedAt = Date.now();
      store.saveSoon();
    }
    if (acc.clientId && acc.clientId !== c.clientId) {
      // no-op; clientId lives on account
    }
    return jwt;
  };

  let assetsPromise = null;
  async function ensureAssets(signal) {
    if (acc.apiKey && acc.orgId && acc.clientId && acc.uid) return;
    if (assetsPromise) return assetsPromise;
    assetsPromise = (async () => {
      if (!acc.clientJwt || !acc.sessionId) {
        throw new CapyError('sign_in_required', '账号缺少 Clerk 登录凭据，请重新登录');
      }
      const c = { clientJwt: acc.clientJwt, sessionId: acc.sessionId };
      const jwt = await origSessionJwt(c, signal);
      if (c.clientJwt) acc.clientJwt = c.clientJwt;
      const clientId = normalizeClientId(acc.clientId) || newClientId();
      acc.clientId = clientId;
      const me = await app.me(jwt, signal, clientId);
      if (me.id) acc.uid = me.id;
      if (me.email) acc.email = me.email;
      const autoName = [me.firstName, me.lastName].filter(Boolean).join(' ');
      if (autoName && (!acc.name || acc.name === '未命名账号' || acc.name === acc.email || acc.name === acc.uid || acc.name === me.email)) {
        acc.name = autoName;
      }
      let orgs = [];
      try {
        orgs = await app.organizations(jwt, signal, clientId);
      } catch {}
      const orgIds = orgs.map((o) => o.id);
      if (acc.orgId && orgIds.length && !orgIds.includes(acc.orgId)) acc.orgId = '';
      if (!acc.orgId) {
        const preferred = me.preferredOrgId && orgIds.includes(me.preferredOrgId) ? me.preferredOrgId : '';
        acc.orgId = preferred || (orgIds.length === 1 ? orgIds[0] : '') || acc.orgId;
      }
      acc.orgIds = orgIds.length ? orgIds : (acc.orgId ? [acc.orgId] : []);
      if (!acc.orgId) {
        throw new CapyError('invalid_request', orgs.length > 1 ? '这个 Capy 账号有多个组织，请在添加账号时指定 orgId' : '这个 Capy 账号没有组织，请先在 Capy 完成初始化');
      }
      if (!acc.apiKey) {
        const key = await app.mintApiKey(jwt, acc.orgId, cfg.API_KEY_NAME, signal, clientId);
        acc.apiKey = key.plaintext;
        acc.apiKeyId = key.keyId || '';
        acc.apiKeyMintedAt = Date.now();
      }
      acc.updatedAt = Date.now();
      store.saveSoon();
      clerk = { clientJwt: acc.clientJwt, sessionId: acc.sessionId };
    })();
    try {
      await assetsPromise;
    } finally {
      assetsPromise = null;
    }
  }

  async function getSession(signal) {
    await ensureAssets(signal);
    const { auth } = buildSession(acc);
    return sessionOfAuth(auth);
  }

  async function refreshAssets(signal) {
    // Force re-mint API key after 401/403 and verify the Clerk session.
    const c = { clientJwt: acc.clientJwt, sessionId: acc.sessionId };
    const jwt = await origSessionJwt(c, signal);
    if (c.clientJwt) acc.clientJwt = c.clientJwt;
    if (acc.apiKey) {
      try {
        await publicApi.listModels(acc.apiKey, signal);
        return;
      } catch (error) {
        if (!isAuthError(error)) throw error;
      }
    }
    const clientId = normalizeClientId(acc.clientId) || newClientId();
    acc.clientId = clientId;
    const me = await app.me(jwt, signal, clientId);
    if (me.id) acc.uid = me.id;
    if (me.email) acc.email = me.email;
    let orgId = acc.orgId;
    if (!orgId) {
      const orgs = await app.organizations(jwt, signal, clientId);
      orgId = orgs.length === 1 ? orgs[0].id : me.preferredOrgId || '';
    }
    if (!orgId) throw new CapyError('invalid_request', '账号缺少组织 ID');
    acc.orgId = orgId;
    if (!Array.isArray(acc.orgIds) || !acc.orgIds.length) acc.orgIds = [orgId];
    const key = await app.mintApiKey(jwt, orgId, cfg.API_KEY_NAME, signal, clientId);
    acc.apiKey = key.plaintext;
    acc.apiKeyId = key.keyId || '';
    acc.apiKeyMintedAt = Date.now();
    acc.updatedAt = Date.now();
    store.saveSoon();
    clerk = { clientJwt: acc.clientJwt, sessionId: acc.sessionId };
  }

  async function probe(signal) {
    await ensureAssets(signal);
    let jwt;
    try {
      jwt = await origSessionJwt({ clientJwt: acc.clientJwt, sessionId: acc.sessionId }, signal);
    } catch (e) {
      if (isAuthError(e) || e instanceof CapyError) throw e;
      throw new CapyError('session_expired', e.message || 'Capy 会话失效');
    }
    const me = await app.me(jwt, signal, acc.clientId);
    if (me.id) acc.uid = me.id;
    if (me.email) acc.email = me.email;
    const models = await publicApi.listModels(acc.apiKey, signal);
    return { me, models: models.items || [] };
  }

  async function balance(signal) {
    await ensureAssets(signal);
    return publicApi.balance(acc.apiKey, signal);
  }

  async function usage(signal) {
    await ensureAssets(signal);
    return usageCase.load(acc.apiKey, signal);
  }

  async function ensureDevice(signal) {
    const session = await getSession(signal);
    return device.ensure(session, signal);
  }

  async function refreshDeviceFields() {
    try {
      const key = `${acc.uid || acc.name}@${acc.orgId}`;
      const credential = await deviceStore.load(key);
      if (credential) {
        let changed = false;
        if (acc.deviceId !== credential.deviceId) { acc.deviceId = credential.deviceId; changed = true; }
        if (acc.deviceToken !== credential.token) { acc.deviceToken = credential.token; changed = true; }
        if (acc.deviceName !== credential.name) { acc.deviceName = credential.name; changed = true; }
        const info = device.peek(sessionOfAuthCached());
        if (acc.deviceOnline !== (info.connected === true)) { acc.deviceOnline = info.connected === true; changed = true; }
        if (changed) {
          acc.updatedAt = Date.now();
          store.saveSoon();
        }
      }
    } catch {}
    return { id: acc.deviceId || '', name: acc.deviceName || '', connected: acc.deviceOnline === true };
  }

  function sessionOfAuthCached() {
    return sessionOfAuth(buildSession(acc).auth);
  }

  function close() {
    try {
      runtimeDevice.close();
    } catch {}
  }

  return {
    acc,
    fetchImpl,
    app,
    publicApi,
    realtime,
    deviceRuntime: runtimeDevice,
    device,
    login,
    catalog,
    chat,
    usageCase,
    tools,
    workspaceResolver,
    minimalGate,
    getSession,
    ensureAssets,
    refreshAssets,
    probe,
    balance,
    usage,
    ensureDevice,
    refreshDeviceFields,
    close,
    logger: accountLogger(acc),
  };
}

/**
 * Stable-looking random device name (persisted on the account) so upstream
 * workspace titles like "<name> Worktree" don't leak the gateway name.
 */
function randomDeviceName() {
  const adjectives = ['blue', 'calm', 'swift', 'quiet', 'bold', 'lucky', 'green', 'silver', 'amber', 'bright', 'warm', 'cool', 'gentle', 'rapid', 'steady', 'mellow'];
  const animals = ['fox', 'otter', 'panda', 'tiger', 'eagle', 'whale', 'koala', 'lynx', 'heron', 'dolphin', 'badger', 'falcon', 'robin', 'marten', 'ibis', 'yak'];
  const pick = (list) => list[randomInt(list.length)];
  return `${pick(adjectives)}-${pick(animals)}-${randomInt(1000, 10000)}`;
}

export function getRuntime(acc) {
  let rt = runtimes.get(acc.id);
  if (!rt) {
    rt = createRuntime(acc);
    runtimes.set(acc.id, rt);
  }
  return rt;
}

export function invalidateRuntime(accId) {
  const rt = runtimes.get(accId);
  if (rt) {
    try {
      rt.close();
    } catch {}
    runtimes.delete(accId);
  }
}

export function closeAllRuntimes() {
  for (const rt of runtimes.values()) {
    try {
      rt.close();
    } catch {}
  }
  runtimes.clear();
}

export { conversations, nativeToolGuard, toolBridge, deviceStore, FALLBACK_MODELS, logger, clock, ids, cache };

/** Resolve a cookie-based login credential into a session auth record. */
export async function loginWithCookie(input, app) {
  const combined = combineCookieInputs(String(input.clerkCookie || ''), String(input.sessionCookie || ''));
  const credential = await resolveCookieCredential(combined, { clerk: app.clerk });
  return credential;
}

export { CapyAppClient, CapyPublicClient, RealtimeClient, HeadlessDeviceRuntime, FileSecretStore, FileConversationStore, createDesktopVersionProbe, combineCookieInputs, resolveCookieCredential, CapyError, isAuthError, isAccountSuspended, sessionOfAuth, normalizeClientId, newClientId, deriveClientId, normalizeWorkspace, ChatUseCase, CatalogUseCase, ConversationRegistry, DeviceUseCase, LoginUseCase, MinimalVariantGate, NativeToolGuard, PromptToolBridge, ToolBridgeHub, UsageUseCase, WorkspaceResolver, MemoryCache, SystemClock, SystemIds, ConsoleLogger, createHash };
