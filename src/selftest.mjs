import { cfg } from './config.mjs';
import { log, maskSecret, readBodyLimited } from './util.mjs';
import * as keys from './api-keys.mjs';
import * as logs from './logs.mjs';
import { SSEParser, ChatAggregator, usageTokens } from './sse.mjs';
import { createFetchFor } from './net.mjs';

const DEFAULT_MESSAGE = process.env.CAPY2API_SELFTEST_MESSAGE || '你是谁，出来干活了';
const DEFAULT_TIMEOUT_MS = 120000;
const DEFAULT_MAX_TOKENS = 1024;
const MAX_TEXT = 20000;

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function loopbackHost() {
  const h = cfg.HOST;
  return !h || h === '0.0.0.0' || h === '::' ? '127.0.0.1' : h;
}

function pickKey(keyId) {
  const all = keys.list();
  if (!all.length) return null;
  return (keyId && all.find((k) => k.id === keyId)) || all[0];
}

function keyOptions() {
  return keys.list().map((k) => ({ id: k.id, name: k.name, preview: maskSecret(k.key) }));
}

export function defaults() {
  return {
    message: DEFAULT_MESSAGE,
    maxTokens: DEFAULT_MAX_TOKENS,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    authDisabled: keys.authDisabled(),
    keys: keyOptions(),
    loopback: `http://${loopbackHost()}:${cfg.PORT}/v1/chat/completions`,
  };
}

function logSince(id, model) {
  const list = logs.list(10).filter((e) => e.id > id);
  if (!list.length) return null;
  return list.find((e) => e.model === model) || list[0];
}

function clip(s) {
  const str = String(s == null ? '' : s);
  if (str.length <= MAX_TEXT) return str;
  return str.slice(0, MAX_TEXT) + `\n…(已截断,原文共 ${str.length} 字符)`;
}

function parseSseResponse(text) {
  const parser = new SSEParser();
  const agg = new ChatAggregator();
  const chunks = parser.push(Buffer.from(text));
  for (const obj of chunks) agg.addChunk(obj);
  const done = agg.toCompletion('');
  const ch = done.choices[0] || {};
  const m = ch.message || {};
  return {
    content: m.content || '',
    reasoning: m.reasoning_content || '',
    finishReason: ch.finish_reason || '',
    usage: usageTokens(done.usage),
    chunks: chunks.length,
  };
}

export async function run(opts = {}) {
  const model = String(opts.model || '').trim();
  if (!model) throw Object.assign(new Error('缺少 model：请先拉取模型列表并选择一个'), { status: 400 });
  const message = String(opts.message == null ? '' : opts.message).trim() || DEFAULT_MESSAGE;
  const stream = !!opts.stream;
  const timeoutMs = clamp(Number(opts.timeoutMs) || DEFAULT_TIMEOUT_MS, 5000, 600000);
  const rawMax = opts.maxTokens === undefined || opts.maxTokens === null || opts.maxTokens === '' ? DEFAULT_MAX_TOKENS : Number(opts.maxTokens);
  const maxTokens = Number.isFinite(rawMax) ? Math.floor(clamp(rawMax, 0, 128000)) : DEFAULT_MAX_TOKENS;
  const payload = { model, messages: [{ role: 'user', content: message }], stream };
  if (maxTokens > 0) payload.max_tokens = maxTokens;

  const noAuth = keys.authDisabled();
  const keyRec = noAuth ? { id: 'noauth', name: '未启用鉴权', key: '' } : pickKey(opts.keyId);
  if (!keyRec) {
    return {
      ok: false, stage: 'key', status: 0, model, message, stream,
      error: '后台没有任何 API Key，鉴权链路无法验证 —— 请先在「API Key」页创建一个',
    };
  }
  const headers = {
    'Content-Type': 'application/json',
    Accept: stream ? 'text/event-stream' : 'application/json',
  };
  if (keyRec.key) headers.Authorization = 'Bearer ' + keyRec.key;
  const logBefore = (logs.list(1)[0] || {}).id || 0;
  const started = Date.now();
  const base = { model, message, stream, keyName: keyRec.name, maxTokens: payload.max_tokens || 0 };
  const fetchImpl = createFetchFor('');
  let res;
  try {
    res = await fetchImpl(`http://${loopbackHost()}:${cfg.PORT}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    return Object.assign({ ok: false, stage: 'connect', status: 0, ms: Date.now() - started, error: '无法连接本代理: ' + e.message }, base);
  }
  const firstByteMs = Date.now() - started;
  const text = await res.text().catch(() => '');
  if (!res.ok) {
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {}
    const err = (parsed && parsed.error) || {};
    const entry = logSince(logBefore, model);
    return Object.assign({
      ok: false,
      stage: res.status === 401 || res.status === 403 ? 'auth' : 'upstream',
      status: res.status,
      ms: Date.now() - started,
      firstByteMs,
      error: err.message || text.slice(0, 300) || 'HTTP ' + res.status,
      details: String(err.details || '').slice(0, 1000),
      pool: err.pool || null,
      account: entry ? entry.account : '',
    }, base);
  }
  let out;
  try {
    const contentType = String(res.headers.get('content-type') || '');
    if (/event-stream/i.test(contentType)) {
      const parsed = parseSseResponse(text);
      out = {
        transport: 'stream', chunks: parsed.chunks, firstChunkMs: 0, model,
        content: parsed.content, reasoning: parsed.reasoning,
        finishReason: parsed.finishReason, usage: parsed.usage,
      };
    } else {
      const obj = JSON.parse(text || '{}');
      const ch = (obj.choices || [])[0] || {};
      const m = ch.message || {};
      out = {
        transport: 'json', chunks: 0, firstChunkMs: 0, model: obj.model || model,
        content: m.content || '', reasoning: m.reasoning_content || '',
        finishReason: ch.finish_reason || '', usage: usageTokens(obj.usage),
      };
    }
  } catch (e) {
    return Object.assign({ ok: false, stage: 'body', status: 200, ms: Date.now() - started, firstByteMs, error: '响应体读取失败: ' + e.message }, base);
  }
  const entry = logSince(logBefore, model);
  return Object.assign({
    ok: true,
    stage: 'ok',
    status: 200,
    ms: Date.now() - started,
    firstByteMs,
    transport: out.transport,
    chunks: out.chunks,
    firstChunkMs: out.firstChunkMs,
    answerModel: out.model,
    finishReason: out.finishReason,
    tokensIn: out.usage.tokensIn,
    tokensOut: out.usage.tokensOut,
    content: clip(out.content),
    reasoning: clip(out.reasoning),
    contentEmpty: !String(out.content || '').trim(),
    account: entry ? entry.account : '',
  }, base);
}

export { DEFAULT_MESSAGE, DEFAULT_TIMEOUT_MS };
