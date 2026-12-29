import { cfg } from './config.mjs';
import { sendJSON, log, randomId, parseRetryAfterMs, maskSecret as require_mask } from './util.mjs';
import * as keys from './api-keys.mjs';
import * as pool from './account-pool.mjs';
import * as usage from './usage.mjs';
import * as logs from './logs.mjs';
import * as reqlog from './reqlog.mjs';
import * as sticky from './sticky.mjs';
import { getRuntime, FALLBACK_MODELS, conversations } from './capy-runtime.mjs';
import { ensureAccountReady, refreshAccountKey, refreshBalance, fetchForAccount } from './capy-service.mjs';
import { accountKey as sessionAccountKey } from './capy/domain/account.mjs';
import {
  CapyError, isAuthError, isAccountSuspended, toOpenAiError, retryAfterSeconds,
} from './capy/domain/errors.mjs';
import {
  parseChatRequest, encodeCompletion, encodeChatStream, encodeToolCallCompletion, encodeToolCallStream,
  encodeErrorResponse, encodeModelList,
} from './capy/protocol/openai.mjs';
import {
  parseResponsesRequest, encodeResponsesCompletion, encodeResponsesStream, encodeResponsesToolStream,
} from './capy/protocol/responses.mjs';
import { resolveModelId, reasoningModeOf } from './capy/domain/model.mjs';
import { sessionRouteKeyOf } from './capy/application/conversation.mjs';
import { collectAttachments } from './capy/application/attachments.mjs';
import { sanitizeMessageUserMessages, sanitizeMessageUserStream, sniffToolPrefix, sniffToolStream } from './capy/application/tool-sniff.mjs';
import { estimateTokens, estimateTokensOfMessages } from './capy/adapters/platform/token-estimate.mjs';
import { createGuardedFetch } from './capy/adapters/platform/guarded-fetch.mjs';
import { CapyError as CapyErr } from './capy/domain/errors.mjs';

const MODEL_PATHS = new Set(['/v1/models', '/models']);
const CHAT_PATHS = new Set(['/v1/chat/completions', '/chat/completions']);
const RESPONSES_PATHS = new Set(['/v1/responses', '/responses']);
const USAGE_PATHS = new Set(['/v1/usage', '/usage']);

function requestHeader(req, name) {
  const v = req.headers[name.toLowerCase()];
  if (Array.isArray(v)) return v.join(', ');
  return v || '';
}

function decodeHeaderPath(value) {
  if (!value) return '';
  let decoded = String(value);
  try {
    decoded = decodeURIComponent(decoded);
  } catch {}
  if (process.platform === 'win32') {
    const m = /^\/mnt\/([a-zA-Z])\/(.*)$/u.exec(decoded);
    if (m) return `${m[1].toUpperCase()}:\\${m[2].replaceAll('/', '\\')}`;
  }
  return decoded;
}

function conversationOf(req, body, route) {
  const clientFingerprint = `${route}|${requestHeader(req, 'originator').trim()}|${requestHeader(req, 'user-agent').trim()}`;
  const magpieSession = requestHeader(req, 'x-magpie-session').trim() || requestHeader(req, 'x-magpie-session-id').trim();
  const magpieSubagent = requestHeader(req, 'x-magpie-subagent').trim() || requestHeader(req, 'x-magpie-subagent-id').trim();
  const magpieParent = requestHeader(req, 'x-magpie-parent-subagent').trim() || requestHeader(req, 'x-magpie-parent-subagent-id').trim();
  if (magpieSession || magpieSubagent) {
    return { clientFingerprint, sessionId: magpieSession, subagentId: magpieSubagent, parentSubagentId: magpieParent, declared: true };
  }
  const opencodeParent = requestHeader(req, 'x-opencode-parent-session-id').trim();
  const opencodeSession = requestHeader(req, 'x-opencode-session-id').trim()
    || requestHeader(req, 'x-opencode-session').trim();
  if (opencodeParent) {
    return { clientFingerprint, sessionId: opencodeParent, subagentId: opencodeSession, parentSubagentId: '', declared: true };
  }
  if (opencodeSession) {
    return { clientFingerprint, sessionId: opencodeSession, subagentId: '', parentSubagentId: '', declared: true };
  }
  const claudeSession = requestHeader(req, 'x-claude-code-session-id').trim();
  if (claudeSession) {
    return {
      clientFingerprint,
      sessionId: claudeSession,
      subagentId: requestHeader(req, 'x-claude-code-agent-id').trim(),
      parentSubagentId: requestHeader(req, 'x-claude-code-parent-agent-id').trim(),
      declared: true,
    };
  }
  const generic = requestHeader(req, 'x-magpie-conversation').trim()
    || requestHeader(req, 'x-capy-session').trim()
    || requestHeader(req, 'x-session-id').trim()
    || requestHeader(req, 'x-session-affinity').trim()
    || requestHeader(req, 'session-id').trim()
    || requestHeader(req, 'session_id').trim()
    || requestHeader(req, 'x-conversation-id').trim()
    || requestHeader(req, 'conversation-id').trim()
    || requestHeader(req, 'x-multi-turn-session-id').trim()
    || requestHeader(req, 'x-litellm-session-id').trim()
    || requestHeader(req, 'x-tfy-conversation-id').trim()
    || (body && typeof body.prompt_cache_key === 'string' ? body.prompt_cache_key.trim() : '');
  return { clientFingerprint, sessionId: generic, subagentId: '', parentSubagentId: '', declared: Boolean(generic) };
}

// A session's thread lives on one account. After a gateway restart the
// in-memory sticky map is empty, so look up the persisted thread binding to
// pick that same account before falling back to the configured strategy.
function preferredAccountId(sessionRouteKey, previousResponseId) {
  let entry;
  if (previousResponseId)
    entry = conversations.ownerOfResponse(previousResponseId);
  else if (sessionRouteKey)
    entry = conversations.findBySessionKey(sessionRouteKey)[0];
  if (!entry || entry.dropped || !entry.accountKey)
    return '';
  const acc = pool.getRawAccounts().find((item) => `${item.uid || item.name}@${item.orgId}` === entry.accountKey);
  return acc ? acc.id : '';
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const done = (err, value) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(value);
    };
    req.on('data', (c) => {
      if (settled) return;
      total += c.length;
      if (total > cfg.MAX_BODY_BYTES) {
        done(Object.assign(new Error(`请求体超过 ${cfg.MAX_BODY_BYTES} 字节上限`), { status: 413 }));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (settled) return;
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text.trim()) return done(null, {});
      try {
        done(null, JSON.parse(text));
      } catch {
        done(Object.assign(new Error('请求体不是合法 JSON'), { status: 400 }));
      }
    });
    req.on('error', (e) => done(e));
  });
}

function extractBearer(req) {
  const auth = requestHeader(req, 'authorization');
  if (/^Bearer\s+/i.test(auth)) return auth.replace(/^Bearer\s+/i, '').trim();
  const xApiKey = requestHeader(req, 'x-api-key');
  if (xApiKey) return xApiKey.trim();
  const apiKey = requestHeader(req, 'api-key');
  if (apiKey) return apiKey.trim();
  return '';
}

function openAiErrorBody(error) {
  return toOpenAiError(error);
}

function errorForPool(message, poolMsg) {
  return { error: { message, type: 'api_error', code: 'no_available_account', pool: poolMsg } };
}

async function resolveModelForAccount(rt, requestedModel, signal, session) {
  let snapshot;
  try {
    snapshot = await rt.catalog.load(rt.acc.apiKey, signal, session);
  } catch (e) {
    if (isAuthError(e)) throw e;
    snapshot = { models: (FALLBACK_MODELS || []).map((m) => ({ ...m, vendor: m.id.split('/')[0], free: false, capabilities: {} })) };
  }
  let models = snapshot.models || [];
  let modelId;
  try {
    modelId = resolveModelId(requestedModel, models);
  } catch (e) {
    // A just-released model may be missing from a degraded catalog; force one
    // refresh before giving up.
    if (e && e.kind === 'model_not_found') {
      try {
        snapshot = await rt.catalog.load(rt.acc.apiKey, signal, session, { forceRefresh: true });
        models = snapshot.models || [];
        modelId = resolveModelId(requestedModel, models);
      } catch (refreshError) {
        if (isAuthError(refreshError)) throw refreshError;
        throw e;
      }
    } else {
      throw e;
    }
  }
  const model = models.find((m) => m.id === modelId);
  return { modelId, model, snapshot };
}

function logEntry(ctx, status, ok, extra = {}) {
  const latencyMs = Date.now() - ctx.started;
  const entry = {
    v: 1,
    reqId: ctx.reqId,
    ts: Date.now(),
    path: ctx.path,
    model: ctx.model || '',
    accountId: ctx.account ? ctx.account.id : '',
    accountName: ctx.account ? ctx.account.name : '',
    keyId: ctx.keyRec ? ctx.keyRec.id : '',
    keyName: ctx.keyName,
    status,
    stream: !!ctx.stream,
    ok,
    countUsage: true,
    tokensIn: Number(extra.tokensIn) || 0,
    tokensOut: Number(extra.tokensOut) || 0,
    credits: extra.credits === undefined ? null : extra.credits,
    cacheHit: Number(extra.cacheHit) || 0,
    cacheMiss: Number(extra.cacheMiss) || 0,
    firstTokenMs: Number(extra.firstTokenMs) || 0,
    latencyMs,
    genMs: Number(extra.genMs) || 0,
    ip: ctx.ip || '',
    sessionKey: ctx.sessionKey ? String(ctx.sessionKey).slice(0, 12) : '',
    error: String(extra.error || '').slice(0, 500),
    source: extra.source || '',
  };
  reqlog.append(entry);
  logs.push({
    reqId: ctx.reqId,
    path: ctx.path,
    model: ctx.model || '',
    account: ctx.account ? ctx.account.name : '',
    keyName: ctx.keyName,
    status,
    ms: latencyMs,
    stream: !!ctx.stream,
    tokensIn: entry.tokensIn,
    tokensOut: entry.tokensOut,
    credits: entry.credits,
    cacheHit: entry.cacheHit,
    cacheMiss: entry.cacheMiss,
    firstTokenMs: entry.firstTokenMs,
    error: entry.error,
  });
  return entry;
}

function recordSuccess(ctx, info = {}, status = 200) {
  const tokensIn = Number(info.tokensIn) || 0;
  const tokensOut = Number(info.tokensOut) || 0;
  const credits = info.credits === undefined ? null : info.credits;
  const firstTokenMs = Number(info.firstTokenMs) || 0;
  const latencyMs = Date.now() - ctx.started;
  const genMs = Math.max(0, latencyMs - firstTokenMs);
  pool.recordResult(ctx.account, {
    success: true,
    tokensIn,
    tokensOut,
    credits,
    cacheHit: info.cacheHit || 0,
    cacheMiss: info.cacheMiss || 0,
  });
  keys.recordUse(ctx.keyRec, {
    tokensIn,
    tokensOut,
    credits,
    cacheHit: info.cacheHit || 0,
    cacheMiss: info.cacheMiss || 0,
  });
  usage.recordSuccess({
    account: ctx.account,
    keyRec: ctx.keyRec,
    model: ctx.model,
    tokensIn,
    tokensOut,
    credits,
    cacheHit: info.cacheHit || 0,
    cacheMiss: info.cacheMiss || 0,
    latencyMs,
    firstTokenMs,
    genMs,
    ts: Date.now(),
  });
  logEntry(ctx, status, true, {
    tokensIn, tokensOut, credits,
    cacheHit: info.cacheHit || 0,
    cacheMiss: info.cacheMiss || 0,
    firstTokenMs,
    genMs,
    source: info.source || '',
  });
}

function recordFailure(ctx, status, errorText, info = {}) {
  usage.recordFailure({
    account: ctx.account,
    keyRec: ctx.keyRec,
    model: ctx.model,
    latencyMs: Date.now() - ctx.started,
  });
  logEntry(ctx, status, false, {
    error: errorText,
    source: info.source || '',
  });
}

function writeJsonError(res, status, message, extra = {}) {
  if (res.headersSent) return;
  sendJSON(res, status, { error: { message, type: 'api_error', ...extra } });
}

function classifyFailure(error) {
  if (error instanceof CapyError) {
    if (error.kind === 'session_expired' || error.kind === 'sign_in_required') return { action: 'expired', error };
    if (error.kind === 'rate_limited') return { action: 'cooldown', error, cooldownMs: error.retryAfterMs || 0 };
    if (error.kind === 'insufficient_quota') return { action: 'cooldown', error, cooldownMs: 0 };
    if (error.kind === 'region_unsupported' || (isAccountSuspended && isAccountSuspended(error))) return { action: 'expired', error };
    if (error.kind === 'invalid_request' || error.kind === 'model_not_found' || error.kind === 'not_implemented' || error.kind === 'audit_blocked') {
      return { action: 'fail_no_rotate', error };
    }
    return { action: 'next', error };
  }
  return { action: 'next', error };
}

async function prepareRequest(ctx, acc, body, isResponses, req, signal) {
  const rt = getRuntime(acc);
  const session = await rt.getSession(signal);
  await rt.ensureAssets(signal);
  const requestBody = isResponses ? parseResponsesRequest(body) : parseChatRequest(body);
  if (!isResponses && body && typeof body === 'object') {
    // Accept non-OpenAI params silently; Capy has fixed sampling parameters.
  }
  const messages = sanitizeMessageUserMessages(requestBody.messages);
  const promptTokens = estimateTokensOfMessages(messages);
  const requestedModel = typeof requestBody.model === 'string' ? requestBody.model.trim() : '';
  const { modelId, model, snapshot } = await resolveModelForAccount(rt, requestedModel, signal, session);
  const reasoningMode = reasoningModeOf(requestBody, model);
  const fetchImpl = fetchForAccount(acc);
  const attachmentFetch = createGuardedFetch(fetchImpl, {
    maxRedirects: 3,
    timeoutMs: 15000,
    allowPorts: [80, 443],
  });
  const prepared = await collectAttachments(messages, {
    fetchImpl,
    directFetch: attachmentFetch,
    ...(signal ? { signal } : {}),
  });
  const files = prepared.attachments.length > 0
    ? await rt.publicApi.uploadFiles(acc.apiKey, prepared.attachments, signal)
    : [];
  const route = ctx.path;
  const conversation = conversationOf(req, body, route);
  const responseId = isResponses ? `resp_${randomId('r').replace('r_', '').slice(0, 24)}` : '';
  const previousEntry = isResponses && requestBody.previousResponseId
    ? conversations.getResponse(requestBody.previousResponseId, { accountKey: sessionAccountKey(session, acc), orgId: acc.orgId })
    : undefined;
  if (isResponses && requestBody.previousResponseId && !previousEntry) {
    throw new CapyError('invalid_request', 'previous_response_id 不存在或已过期');
  }
  return {
    rt, session, requestBody, messages, promptTokens, modelId, model, reasoningMode,
    prepared, files, conversation, responseId, previousEntry, snapshot,
  };
}

async function runOneAttempt(ctx, acc, body, isResponses, req, signal) {
  const prepared = await prepareRequest(ctx, acc, body, isResponses, req, signal);
  const {
    rt, session, requestBody, messages, promptTokens, modelId, model, reasoningMode,
    prepared: attached, files, conversation, responseId, previousEntry,
  } = prepared;
  const accountKey = sessionAccountKey(session, acc);
  const configuredVariant = cfg.PROMPT_VARIANT || 'auto';
  const state = { activeThreadId: '', canceled: false };
  const workDir = decodeHeaderPath(requestHeader(req, 'x-magpie-work-dir'));
  const run = {
    ...(signal ? { signal } : {}),
    modelId,
    ...(reasoningMode ? { reasoningMode } : {}),
    ...(files.length > 0 ? { files } : {}),
    ...(workDir ? { workDir } : {}),
    conversation: requestBody.conversationId
      ? { ...conversation, conversationId: requestBody.conversationId }
      : conversation,
    ...(previousEntry ? { reuseEntry: previousEntry } : {}),
    ...(isResponses && (requestBody.conversationId || requestBody.previousResponseId) ? { deltaInput: true } : {}),
    ...(isResponses && requestBody.store !== false ? { responseId } : {}),
    onThread: (thread) => {
      state.activeThreadId = thread.id;
      if (state.canceled || signal?.aborted) void rt.chat.cancel(session, thread.id);
    },
    onVariantFallback: () => {
      rt.minimalGate?.markUnsupported?.(accountKey);
    },
    ...(configuredVariant === 'minimal' && rt.minimalGate && !rt.minimalGate.isUnsupported(accountKey)
      ? { promptVariant: 'minimal' }
      : {}),
  };
  const events = sanitizeMessageUserStream(rt.chat.stream(session, {
    ...requestBody,
    messages: attached.messages,
  }, run));
  const meta = {
    id: isResponses ? responseId : `chatcmpl-${randomId('c').replace('c_', '').slice(0, 24)}`,
    model: modelId,
    created: Math.floor(Date.now() / 1000),
  };
  const allowedNames = (requestBody.tools || []).map((tool) => tool.function.name);
  const wantsTools = (requestBody.tools?.length || 0) > 0;
  return {
    ...prepared,
    run, events, meta, allowedNames, wantsTools, promptTokens, state,
  };
}

function tapEvents(events, onEvent) {
  return (async function* () {
    for await (const event of events) {
      try {
        onEvent(event);
      } catch {}
      yield event;
    }
  })();
}

async function collectOutput(events) {
  return (async () => {
    let text = '';
    let reasoning = '';
    for await (const event of events) {
      if (event.type === 'delta') text += event.text;
      else if (event.type === 'reasoning') reasoning += event.text;
      else if (event.type === 'final' && !text) text = event.text;
      else if (event.type === 'error') throw event.error;
    }
    return { text, reasoning, calls: [] };
  })();
}

function accountKeyForSticky(id, model) {
  return `key:${id}|model:${model}`;
}

async function validateKey(req, res) {
  const presented = extractBearer(req);
  const keyRec = keys.verify(presented);
  if (!keyRec) {
    writeJsonError(res, 401, 'API key 无效或缺失', { type: 'authentication_error', code: 'invalid_api_key' });
    return null;
  }
  return keyRec;
}

async function fetchModelsForAccount(acc) {
  const rt = getRuntime(acc);
  let session;
  try {
    session = await rt.getSession(undefined);
  } catch {}
  const snapshot = await rt.catalog.load(acc.apiKey, undefined, session);
  return snapshot.models || [];
}

function staticModelsList() {
  return (FALLBACK_MODELS || []).map((m) => ({
    id: m.id,
    object: 'model',
    created: 0,
    owned_by: m.id.split('/')[0] || 'capy',
    name: m.name || m.id,
    context_window: m.context || 0,
  }));
}

async function handleModels(req, res, ctx) {
  const keyRec = await validateKey(req, res);
  if (!keyRec) return true;
  const allow = keyRec.models || [];
  // Merge the live catalog from the first healthy account with the static
  // fallback so the model list is available even before an account is added.
  let list = [];
  try {
    const acc = pool.pickAccount(new Set());
    if (acc) {
      const models = await fetchModelsForAccount(acc);
      list = models.map((m) => ({
        id: m.id,
        object: 'model',
        created: 0,
        owned_by: m.vendor || (m.id.split('/')[0] || 'capy'),
        name: m.name,
        context_window: m.context || 0,
        free: m.free === true,
        reasoning_efforts: m.reasoningModes || [],
      }));
    }
  } catch (e) {
    log('[models] live catalog failed:', e.message);
  }
  if (!list.length) list = staticModelsList();
  if (allow.length) list = list.filter((m) => allow.includes(String(m.id)));
  sendJSON(res, 200, { object: 'list', data: list });
  return true;
}

async function handleUsage(req, res) {
  const keyRec = await validateKey(req, res);
  if (!keyRec) return true;
  const t = keyRec.readonly ? usage.keyTotals(keyRec.id) : null;
  const usedTokens = t ? t.tokens : (keyRec.usedTokens || 0);
  const usedCredits = t ? t.credits : (keyRec.usedCredits || 0);
  const limitTokens = keyRec.quotaTokens || 0;
  const limitCredits = keyRec.quotaCredits || 0;
  const remaining = (limit, used) => (limit > 0 ? Math.max(0, Math.round((limit - used) * 1e8) / 1e8) : null);
  sendJSON(res, 200, {
    object: 'usage',
    key: {
      name: keyRec.name,
      preview: require_mask(keyRec.key),
      enabled: keyRec.enabled !== false,
      expired: !!(keyRec.expiresAt && keyRec.expiresAt < Date.now()),
      expires_at: keyRec.expiresAt || 0,
      models: keyRec.models || [],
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
    requests: keyRec.reqCount || 0,
    last_used_at: keyRec.lastUsed || 0,
    data_source: 'panel-recorded',
    snapshot_at: Date.now(),
  });
  return true;
}

async function handleChat(req, res, ctx, isResponses) {
  const keyRec = await validateKey(req, res);
  if (!keyRec) return true;
  let body;
  try {
    body = await readJsonBody(req);
  } catch (e) {
    writeJsonError(res, e.status || 400, e.message, { type: 'invalid_request_error' });
    return true;
  }
  ctx.keyRec = keyRec;
  ctx.keyName = keyRec.name;
  const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';
  if (!requestedModel) {
    writeJsonError(res, 400, '缺少 model', { type: 'invalid_request_error' });
    return true;
  }
  const modelCheck = keys.check(keyRec, { model: requestedModel });
  if (modelCheck) {
    writeJsonError(res, modelCheck.status, modelCheck.message, { type: modelCheck.type, code: modelCheck.code });
    return true;
  }
  ctx.model = requestedModel;
  ctx.stream = body.stream === true;
  ctx.sessionKey = sticky.keyFor({ headers: req.headers, body, keyId: keyRec.id, model: requestedModel });
  let parsedRequest = null;
  try {
    parsedRequest = isResponses ? parseResponsesRequest(body) : parseChatRequest(body);
  } catch {}
  const conversation = conversationOf(req, body, ctx.path);
  const routeConversation = parsedRequest?.conversationId
    ? { ...conversation, conversationId: parsedRequest.conversationId }
    : conversation;
  const sessionRouteKey = sessionRouteKeyOf(routeConversation, parsedRequest?.messages ?? []);
  const previousResponseId = isResponses && typeof body.previous_response_id === 'string'
    ? body.previous_response_id.trim()
    : '';
  const preferredAccount = preferredAccountId(sessionRouteKey, previousResponseId);
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  const exclude = new Set();
  let lastError = null;
  let lastStatus = 503;
  for (let attempt = 0; attempt < cfg.MAX_ACCOUNT_RETRY; attempt++) {
    const acc = pool.pickAccount(exclude, { sessionKey: ctx.sessionKey, preferredAccountId: preferredAccount });
    if (!acc) break;
    exclude.add(acc.id);
    ctx.account = acc;
    pool.beginAccountRequest(acc.id);
    try {
    let prep = null;
    try {
      prep = await runOneAttempt(ctx, acc, body, isResponses, req, controller.signal);
      const { events, meta, allowedNames, wantsTools, requestBody, promptTokens, modelId, state, rt, session } = prep;
      const cancelActive = () => {
        state.canceled = true;
        if (state.activeThreadId) void rt.chat.cancel(session, state.activeThreadId);
      };
      if (controller.signal.aborted) cancelActive();
      const tap = {
        text: '',
        reasoning: '',
        toolText: '',
        firstTokenMs: 0,
        source: 'capy',
      };
      const onEvent = (event) => {
        if (event.type === 'delta' && event.text) {
          tap.text += event.text;
          if (!tap.firstTokenMs) tap.firstTokenMs = Date.now() - ctx.started;
        } else if (event.type === 'reasoning' && event.text) {
          tap.reasoning += event.text;
          if (!tap.firstTokenMs) tap.firstTokenMs = Date.now() - ctx.started;
        } else if (event.type === 'final' && event.text) {
          if (!tap.text) tap.text = event.text;
          if (!tap.firstTokenMs) tap.firstTokenMs = Date.now() - ctx.started;
        } else if (event.type === 'tool' && Array.isArray(event.calls)) {
          tap.toolText += event.calls.map((c) => `${c.name || ''}${c.arguments || ''}`).join('');
          if (!tap.firstTokenMs) tap.firstTokenMs = Date.now() - ctx.started;
        }
      };
      const estimate = (text) => estimateTokens(text);
      const estimateOut = () => estimate(tap.text) + estimate(tap.reasoning) + estimate(tap.toolText);
      const encodeText = async (streamEvents) => {
        if (isResponses) {
          if (requestBody.stream) {
            const response = encodeResponsesStream(streamEvents, meta, {
              promptTokens,
              estimateCompletionTokens: estimate,
            }, cancelActive);
            return { response, usagePromise: null };
          }
          const output = await collectOutput(streamEvents);
          return {
            response: encodeResponsesCompletion({
              id: meta.id,
              model: meta.model,
              createdAt: meta.created,
              text: output.text,
              reasoning: output.reasoning,
              usage: {
                promptTokens,
                completionTokens: estimate(output.text) + estimate(output.reasoning),
                reasoningTokens: estimate(output.reasoning),
              },
            }),
            usage: {
              tokensIn: promptTokens,
              tokensOut: estimate(output.text) + estimate(output.reasoning),
            },
          };
        }
        if (requestBody.stream) {
          const response = encodeChatStream(streamEvents, meta, {
            promptTokens,
            estimateCompletionTokens: estimate,
          }, cancelActive);
          return { response, usagePromise: null };
        }
        const output = await collectOutput(streamEvents);
        return {
          response: encodeCompletion(meta.id, meta.model, meta.created, output.text, {
            promptTokens,
            completionTokens: estimate(output.text),
          }, output.reasoning),
          usage: {
            tokensIn: promptTokens,
            tokensOut: estimate(output.text) + estimate(output.reasoning),
          },
        };
      };
      let encoded;
      if (wantsTools) {
        if (requestBody.stream) {
          const runRef = prep.run;
          const streamEvents = sniffToolStream(tapEvents(events, onEvent), allowedNames, undefined, () => {
            runRef.toolCallDetected = true;
          });
          encoded = await encodeText(streamEvents);
          encoded.usage = { tokensIn: promptTokens, tokensOut: estimateOut() };
        } else {
          const runRef = prep.run;
          const sniffed = await sniffToolPrefix(tapEvents(events, onEvent), allowedNames, undefined, () => {
            runRef.toolCallDetected = true;
          });
          if (sniffed.kind === 'tool') {
            const calls = sniffed.calls.map((call, index) => ({
              id: typeof call.id === 'string' && call.id ? call.id : `call_${randomId('t').replace('t_', '')}${index}`,
              name: call.name,
              arguments: call.arguments,
            }));
            tap.toolText += calls.map((c) => `${c.name}${c.arguments}`).join('');
            const completionTokens = estimateTokensOfMessages([{ role: 'assistant', content: tap.toolText }]);
            if (isResponses) {
              encoded = {
                response: encodeResponsesCompletion({
                  id: meta.id,
                  model: meta.model,
                  createdAt: meta.created,
                  text: '',
                  calls,
                  usage: { promptTokens, completionTokens },
                }),
                usage: { tokensIn: promptTokens, tokensOut: completionTokens },
              };
            } else {
              encoded = {
                response: encodeToolCallCompletion(meta.id, meta.model, meta.created, calls, {
                  promptTokens,
                  completionTokens,
                }),
                usage: { tokensIn: promptTokens, tokensOut: completionTokens },
              };
            }
          } else {
            encoded = await encodeText(sniffed.events);
          }
        }
      } else {
        encoded = await encodeText(tapEvents(events, onEvent));
      }
      const response = encoded.response;
      if (ctx.stream) {
        ctx.responseStarted = true;
        res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
        const reader = response.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
        res.end();
        recordSuccess(ctx, {
          tokensIn: promptTokens,
          // Streaming usage is only known after the body has been drained;
          // encoded.usage is computed before consumption and would log 0.
          tokensOut: estimateOut(),
          firstTokenMs: tap.firstTokenMs,
          source: 'capy',
        });
      } else {
        const buf = Buffer.from(await response.arrayBuffer());
        ctx.responseStarted = true;
        res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
        res.end(buf);
        recordSuccess(ctx, {
          tokensIn: encoded.usage?.tokensIn || promptTokens,
          tokensOut: encoded.usage?.tokensOut ?? estimateOut(),
          firstTokenMs: tap.firstTokenMs,
          source: 'capy',
        });
      }
      return true;
    } catch (error) {
      if (controller.signal.aborted || res.destroyed) {
        recordFailure(ctx, 499, 'client disconnected');
        log(`[${acc.name}] client disconnected, request aborted`);
        return true;
      }
      const failure = classifyFailure(error);
      lastError = error;
      lastStatus = error instanceof CapyError ? (error.status || 502) : 502;
      if (ctx.responseStarted || res.headersSent) {
        // Headers are already on the wire: never retry on another account, just
        // finish the response and record the failure.
        recordFailure(ctx, lastStatus, error.message);
        log(`[${acc.name}] stream failed after response started: ${error.message}`);
        try { res.end(); } catch {}
        return true;
      }
      if (failure.action === 'fail_no_rotate') {
        recordFailure(ctx, lastStatus, error.message);
        const bodyJson = openAiErrorBody(error);
        const status = bodyJson.error.status || lastStatus;
        sendJSON(res, status, bodyJson, error.kind === 'rate_limited' && retryAfterSeconds(error) ? { 'retry-after': String(retryAfterSeconds(error)) } : {});
        return true;
      }
      if (ctx.sessionKey) sticky.forget(ctx.sessionKey, acc.id);
      if (failure.action === 'expired') {
        if (isAccountSuspended && isAccountSuspended(error)) {
          pool.markExpired(acc, 'Capy 账号已被暂停（capy/AccountSuspended）');
        } else if (acc.apiKey && (error.kind === 'session_expired' || error.kind === 'sign_in_required')) {
          // Try re-minting the API key once before declaring the account expired.
          try {
            await refreshAccountKey(acc.id);
            pool.markActive(acc);
          } catch (refreshError) {
            pool.markExpired(acc, refreshError.message || error.message);
          }
        } else {
          pool.markExpired(acc, error.message);
        }
      } else if (failure.action === 'cooldown') {
        pool.markCooldown(acc, error.message, failure.cooldownMs || parseRetryAfterMs({}, error.message));
      }
      pool.recordResult(acc, { success: false });
      log(`[${acc.name}] request failed: ${error.message}`);
    }
    } finally {
      pool.endAccountRequest(acc.id);
    }
  }
  const poolMsg = pool.describeStatus();
  if (!res.headersSent) {
    if (lastError && lastError instanceof CapyError) {
      const bodyJson = openAiErrorBody(lastError);
      recordFailure(ctx, bodyJson.error.status || lastStatus, lastError.message);
      sendJSON(res, bodyJson.error.status || lastStatus, bodyJson);
    } else {
      const msg = lastError ? `上游请求失败: ${lastError.message}` : `没有可用账号: ${poolMsg}`;
      const status = lastError ? (lastStatus >= 400 ? lastStatus : 503) : 503;
      recordFailure(ctx, status, msg);
      sendJSON(res, status, lastError ? { error: { message: msg, type: 'upstream_error', status } } : errorForPool(msg, poolMsg));
    }
  }
  return true;
}

export async function handle(req, res, p) {
  if (MODEL_PATHS.has(p) && req.method === 'GET') return handleModels(req, res, { path: p });
  if (USAGE_PATHS.has(p) && req.method === 'GET') return handleUsage(req, res);
  if (CHAT_PATHS.has(p) || RESPONSES_PATHS.has(p)) {
    if (req.method !== 'POST') {
      writeJsonError(res, 405, '该端点只支持 POST', { code: 'method_not_allowed' });
      return true;
    }
    const ctx = {
      reqId: randomId('req'),
      path: p,
      started: Date.now(),
      model: '',
      stream: false,
      keyRec: null,
      keyName: '',
      account: null,
      ip: (req.socket && req.socket.remoteAddress) || '',
      sessionKey: '',
      responseStarted: false,
    };
    try {
      return await handleChat(req, res, ctx, RESPONSES_PATHS.has(p));
    } catch (e) {
      log('proxy error:', e.stack || e.message);
      if (!res.headersSent) writeJsonError(res, 500, e.message || '内部错误');
      return true;
    }
  }
  return false;
}

export { staticModelsList, fetchModelsForAccount };
