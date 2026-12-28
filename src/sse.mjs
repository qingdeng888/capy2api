'use strict';
/**
 * SSE 解析与流式聚合。
 * 职责单一:只做"字节流 → chunk 对象"与"chunk 序列 → 完整 chat.completion",
 * 不涉及 HTTP 与账号,便于单独测试。
 */

// 增量 SSE 解析器:喂入任意切分的字节块,吐出 data 行里的 JSON 对象
class SSEParser {
  constructor() {
    this.buf = '';
  }

  // @returns {Array<object>} 本次新解析出的 chunk(已跳过 [DONE] 与心跳注释)
  push(chunk) {
    this.buf += chunk.toString('utf8');
    const out = [];
    let idx;
    // 事件以空行分隔;\r\n\r\n 兼容
    while ((idx = this.buf.search(/\r?\n\r?\n/)) >= 0) {
      const rawEvent = this.buf.slice(0, idx);
      this.buf = this.buf.slice(idx + this.buf.slice(idx).match(/^\r?\n\r?\n/)[0].length);
      for (const line of rawEvent.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          out.push(JSON.parse(payload));
        } catch (_) {
          // 上游偶发的非 JSON data 行直接忽略,不影响转发
        }
      }
    }
    return out;
  }
}

/**
 * 把流式 chunk 序列聚合成一个标准 chat.completion 响应。
 * 用途:客户端请求 stream=false 而上游只会吐 SSE 时,由代理还原成完整 JSON。
 */
class ChatAggregator {
  constructor() {
    this.id = '';
    this.model = '';
    this.created = 0;
    this.usage = null;
    this.choices = new Map(); // index -> { content, reasoning, role, finish_reason, toolCalls:Map }
  }

  slot(i) {
    if (!this.choices.has(i)) {
      this.choices.set(i, { content: '', reasoning: '', role: 'assistant', finish_reason: null, toolCalls: new Map() });
    }
    return this.choices.get(i);
  }

  addChunk(obj) {
    if (!obj || typeof obj !== 'object') return;
    if (obj.id) this.id = obj.id;
    if (obj.model) this.model = obj.model;
    if (obj.created) this.created = obj.created;
    if (obj.usage) this.usage = obj.usage;
    for (const ch of obj.choices || []) {
      const s = this.slot(ch.index || 0);
      const d = ch.delta || ch.message || {};
      if (d.role) s.role = d.role;
      if (typeof d.content === 'string') s.content += d.content;
      if (typeof d.reasoning_content === 'string') s.reasoning += d.reasoning_content;
      for (const tc of d.tool_calls || []) this.addToolCall(s, tc);
      if (ch.finish_reason) s.finish_reason = ch.finish_reason;
    }
  }

  addToolCall(slot, tc) {
    const i = tc.index != null ? tc.index : slot.toolCalls.size;
    if (!slot.toolCalls.has(i)) slot.toolCalls.set(i, { id: '', type: 'function', function: { name: '', arguments: '' } });
    const cur = slot.toolCalls.get(i);
    if (tc.id) cur.id = tc.id;
    if (tc.type) cur.type = tc.type;
    if (tc.function) {
      if (tc.function.name) cur.function.name += tc.function.name;
      if (tc.function.arguments) cur.function.arguments += tc.function.arguments;
    }
  }

  toCompletion(fallbackModel) {
    const choices = [...this.choices.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([index, s]) => {
        const message = { role: s.role || 'assistant', content: s.content };
        if (s.reasoning) message.reasoning_content = s.reasoning;
        if (s.toolCalls.size) {
          message.tool_calls = [...s.toolCalls.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
        }
        return { index, message, finish_reason: s.finish_reason || 'stop' };
      });
    if (choices.length === 0) {
      choices.push({ index: 0, message: { role: 'assistant', content: '' }, finish_reason: 'stop' });
    }
    return {
      id: this.id || 'chatcmpl-' + Date.now().toString(36),
      object: 'chat.completion',
      created: this.created || Math.floor(Date.now() / 1000),
      model: this.model || fallbackModel || 'unknown',
      choices,
      usage: this.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
  }
}

// 从 usage 对象取出输入/输出 token(字段名在不同网关间有出入,做兼容)
function usageTokens(usage) {
  if (!usage || typeof usage !== 'object') return { tokensIn: 0, tokensOut: 0, cacheHit: 0, cacheMiss: 0 };
  const tokensIn = Number(usage.prompt_tokens || usage.input_tokens || 0) || 0;
  const tokensOut = Number(usage.completion_tokens || usage.output_tokens || 0) || 0;
  // 上游提示词缓存命中/未命中 token:同元网关在 usage 顶层给出(实测 2026-11)。
  const cacheHit = Number(usage.prompt_cache_hit_tokens || usage.cache_hit_tokens || 0) || 0;
  const cacheMiss = Number(usage.prompt_cache_miss_tokens || usage.cache_miss_tokens || 0) || 0;
  return { tokensIn, tokensOut, cacheHit, cacheMiss };
}

// 从 usage 里取上游的真实扣费(积分)。字段名以同元/参考实现为准:usage.credit。
// 没这个字段时返回 null —— 调用方据此区分「扣了 0」和「上游没告诉我们」。
function usageCredit(usage) {
  if (!usage || typeof usage !== 'object') return null;
  for (const key of ['credit', 'credits', 'total_credit', 'charged_credit']) {
    const v = usage[key];
    if (v === undefined || v === null || v === '') continue;
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  // 同元网关(实测 2026-11):真实扣费在 usage.quota,不在 usage.credit。
  // 非流式响应带这个对象;流式在带 X-LLM-Store-Resumable 时会被上游省略,
  // 那种情况由 upstream.js 用 x-llm-store-used-day-rmb 响应头做差分兜底。
  const q = usage.quota;
  if (q && typeof q === 'object') {
    for (const key of ['client_charge_amount', 'amount']) {
      const v = q[key];
      if (v === undefined || v === null || v === '') continue;
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return null;
}

export { SSEParser, ChatAggregator, usageTokens, usageCredit };


