import { cfg } from './config.mjs';
import { today, randomId, maskSecret, decodeJwt } from './util.mjs';

export function emptyStats() {
  return {
    date: today(),
    reqTotal: 0,
    reqToday: 0,
    failTotal: 0,
    failToday: 0,
    tokensInTotal: 0,
    tokensInToday: 0,
    tokensOutTotal: 0,
    tokensOutToday: 0,
    creditsToday: 0,
    creditsTotal: 0,
    creditCallsToday: 0,
    creditCallsTotal: 0,
    cacheHitToday: 0,
    cacheHitTotal: 0,
    cacheMissToday: 0,
    cacheMissTotal: 0,
  };
}

function jwtOf(value) {
  return decodeJwt(value);
}

function identityOf(raw) {
  if (!raw || typeof raw !== 'object') return '';
  if (typeof raw.uid === 'string' && raw.uid.trim()) return raw.uid.trim();
  const id = raw.identity;
  if (typeof id === 'string' && id.trim()) return id.trim();
  const claims = jwtOf(raw.clientJwt || raw.refresh);
  if (claims && typeof claims.sub === 'string') return claims.sub;
  return '';
}

/**
 * Normalize several account credential shapes into the internal account record.
 *
 * Supported inputs:
 *  - internal capy2api account (has clientJwt / sessionId and orgId)
 *  - magpie-capy-desktop auth record ({ access, refresh, uid, metadata, accountId })
 *  - exported capy2api JSON (same as internal)
 *  - flat object with clientJwt/client_jwt + sessionId/session_id + orgId/org_id
 */
export function fromCredential(raw, opts = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw.type === 'oauth' && raw.metadata ? raw : raw;
  let clientJwt = typeof src.clientJwt === 'string' ? src.clientJwt.trim() : typeof src.client_jwt === 'string' ? src.client_jwt.trim() : '';
  let sessionId = typeof src.sessionId === 'string' ? src.sessionId.trim() : typeof src.session_id === 'string' ? src.session_id.trim() : '';
  let orgId = typeof src.orgId === 'string' ? src.orgId.trim() : typeof src.org_id === 'string' ? src.org_id.trim() : '';
  let userId = typeof src.uid === 'string' ? src.uid.trim() : typeof src.userId === 'string' ? src.userId.trim() : typeof src.user_id === 'string' ? src.user_id.trim() : '';
  let clientId = typeof src.clientId === 'string' ? src.clientId.trim() : typeof src.client_id === 'string' ? src.client_id.trim() : '';
  let apiKey = typeof src.apiKey === 'string' ? src.apiKey.trim() : typeof src.api_key === 'string' ? src.api_key.trim() : typeof src.access === 'string' ? src.access.trim() : '';
  let apiKeyId = typeof src.apiKeyId === 'string' ? src.apiKeyId.trim() : typeof src.api_key_id === 'string' ? src.api_key_id.trim() : '';
  let email = typeof src.email === 'string' ? src.email.trim() : '';
  let name = typeof src.name === 'string' ? src.name.trim() : typeof src.displayName === 'string' ? src.displayName.trim() : '';
  let deviceId = typeof src.deviceId === 'string' ? src.deviceId.trim() : typeof src.device_id === 'string' ? src.device_id.trim() : '';
  let deviceToken = typeof src.deviceToken === 'string' ? src.deviceToken.trim() : typeof src.device_token === 'string' ? src.device_token.trim() : '';
  let deviceName = typeof src.deviceName === 'string' ? src.deviceName.trim() : typeof src.device_name === 'string' ? src.device_name.trim() : '';
  let source = typeof src.source === 'string' ? src.source : 'manual';
  let apiKeyMintedAt = Number(src.apiKeyMintedAt) || 0;
  const meta = src.metadata && typeof src.metadata === 'object' ? src.metadata : {};
  if (!clientJwt && typeof src.refresh === 'string' && src.refresh.trim().startsWith('{')) {
    try {
      const r = JSON.parse(src.refresh);
      clientJwt = clientJwt || (typeof r.clientJwt === 'string' ? r.clientJwt.trim() : '');
      sessionId = sessionId || (typeof r.sessionId === 'string' ? r.sessionId.trim() : '');
      orgId = orgId || (typeof r.orgId === 'string' ? r.orgId.trim() : '');
      userId = userId || (typeof r.userId === 'string' ? r.userId.trim() : '');
      clientId = clientId || (typeof r.clientId === 'string' ? r.clientId.trim() : '');
    } catch {}
  }
  if (!orgId && typeof meta.orgId === 'string') orgId = meta.orgId.trim();
  if (!userId && typeof meta.userId === 'string') userId = meta.userId.trim();
  if (!clientId && typeof meta.clientId === 'string') clientId = meta.clientId.trim();
  if (!email && typeof meta.email === 'string') email = meta.email.trim();
  if (!name && typeof meta.name === 'string') name = meta.name.trim();
  if (!name && typeof src.accountId === 'string') name = src.accountId.trim();
  if (!apiKeyId && typeof meta.keyId === 'string') apiKeyId = meta.keyId.trim();
  if (!clientJwt) return null;
  if (!sessionId) return null;
  const now = Date.now();
  const uid = String(userId || identityOf({ clientJwt }) || '').trim();
  const accountName = String(opts.name || name || email || uid || '未命名账号').trim();
  return normalizeAccount({
    id: randomId('acc'),
    name: accountName,
    email,
    uid,
    identity: uid,
    orgId,
    orgIds: orgId ? [orgId] : [],
    clientJwt,
    sessionId,
    clientId,
    apiKey,
    apiKeyId,
    apiKeyMintedAt,
    deviceId,
    deviceToken,
    deviceName,
    source,
    status: 'active',
    cooldownUntil: 0,
    lastReason: '',
    proxyMode: 'direct',
    proxyId: '',
    createdAt: now,
    updatedAt: now,
    lastUsed: 0,
    stats: emptyStats(),
    balance: null,
  });
}

export function toExportJson(acc) {
  return {
    type: 'capy2api-account',
    name: acc.name,
    email: acc.email || '',
    uid: acc.uid || '',
    orgId: acc.orgId || '',
    clientJwt: acc.clientJwt || '',
    sessionId: acc.sessionId || '',
    clientId: acc.clientId || '',
    apiKey: acc.apiKey || '',
    apiKeyId: acc.apiKeyId || '',
    deviceId: acc.deviceId || '',
    deviceToken: acc.deviceToken || '',
    deviceName: acc.deviceName || '',
    source: acc.source || '',
    createdAt: acc.createdAt || 0,
    updatedAt: acc.updatedAt || 0,
  };
}

export function balanceView(b) {
  if (!b) return null;
  const has = (v) => (v === undefined ? null : v);
  return {
    available: has(b.available),
    total: has(b.total),
    currency: b.currency || 'USD',
    unlimited: b.unlimited === true,
    periodStart: b.periodStart || '',
    periodEnd: b.periodEnd || '',
    at: b.at || 0,
    error: b.error || '',
    stale: !b.at || !!b.error || Date.now() - b.at >= 60_000,
  };
}

export function publicView(acc) {
  const s = acc.status || 'active';
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email || '',
    uid: acc.uid || '',
    orgId: acc.orgId || '',
    status: s,
    source: acc.source || '',
    expiresAt: acc.expiresAt || 0,
    cooldownUntil: acc.cooldownUntil || 0,
    lastReason: acc.lastReason || '',
    createdAt: acc.createdAt || 0,
    updatedAt: acc.updatedAt || 0,
    lastUsed: acc.lastUsed || 0,
    hasApiKey: !!acc.apiKey,
    apiKeyPreview: acc.apiKey ? maskSecret(acc.apiKey) : '',
    hasDevice: !!(acc.deviceId && acc.deviceToken),
    deviceId: acc.deviceId || '',
    deviceName: acc.deviceName || '',
    deviceOnline: acc.deviceOnline === true,
    sessionOk: acc.sessionOk !== false,
    sessionError: acc.sessionError || '',
    sessionCheckedAt: acc.sessionCheckedAt || 0,
    proxyMode: acc.proxyMode || 'direct',
    proxyId: acc.proxyId || '',
    stats: acc.stats || emptyStats(),
    balance: balanceView(acc.balance),
  };
}

export function normalizeAccount(acc) {
  if (!acc || typeof acc !== 'object') return acc;
  if (!acc.stats) acc.stats = emptyStats();
  for (const [k, v] of Object.entries(emptyStats())) {
    if (acc.stats[k] === undefined) acc.stats[k] = v;
  }
  if (!acc.id) acc.id = randomId('acc');
  if (!acc.name) acc.name = '未命名账号';
  if (!acc.status) acc.status = 'active';
  if (!acc.identity) acc.identity = acc.uid || '';
  if (typeof acc.uid !== 'string') acc.uid = acc.identity || '';
  if (typeof acc.orgId !== 'string') acc.orgId = '';
  if (!Array.isArray(acc.orgIds)) acc.orgIds = acc.orgId ? [acc.orgId] : [];
  if (typeof acc.clientJwt !== 'string') acc.clientJwt = '';
  if (typeof acc.sessionId !== 'string') acc.sessionId = '';
  if (typeof acc.clientId !== 'string') acc.clientId = '';
  if (typeof acc.apiKey !== 'string') acc.apiKey = '';
  if (typeof acc.apiKeyId !== 'string') acc.apiKeyId = '';
  if (typeof acc.deviceId !== 'string') acc.deviceId = '';
  if (typeof acc.deviceToken !== 'string') acc.deviceToken = '';
  if (typeof acc.deviceName !== 'string') acc.deviceName = '';
  if (acc.deviceOnline === undefined) acc.deviceOnline = false;
  if (typeof acc.sessionOk !== 'boolean') acc.sessionOk = true;
  if (typeof acc.sessionError !== 'string') acc.sessionError = '';
  if (typeof acc.sessionCheckedAt !== 'number') acc.sessionCheckedAt = 0;
  if (typeof acc.email !== 'string') acc.email = '';
  if (typeof acc.source !== 'string') acc.source = '';
  if (acc.balance === undefined) acc.balance = null;
  if (!acc.proxyMode) acc.proxyMode = 'direct';
  if (acc.proxyId === undefined) acc.proxyId = '';
  if (!acc.createdAt) acc.createdAt = Date.now();
  if (!acc.updatedAt) acc.updatedAt = acc.createdAt;
  if (!acc.lastUsed) acc.lastUsed = 0;
  if (acc.expiresAt === undefined) acc.expiresAt = 0;
  if (acc.cooldownUntil === undefined) acc.cooldownUntil = 0;
  if (acc.lastReason === undefined) acc.lastReason = '';
  return acc;
}

export function credentialMatches(acc, fresh) {
  return (
    (fresh.uid && acc.uid && fresh.uid === acc.uid && fresh.orgId && acc.orgId && fresh.orgId === acc.orgId) ||
    (fresh.clientJwt && acc.clientJwt === fresh.clientJwt) ||
    (fresh.sessionId && acc.sessionId === fresh.sessionId && fresh.orgId === acc.orgId)
  );
}

export function defaultApiKeyName() {
  return cfg.API_KEY_NAME || 'capy2api';
}
