import test from 'node:test';
import assert from 'node:assert/strict';
import { SSEParser, ChatAggregator, usageTokens, usageCredit } from '../src/sse.mjs';

test('SSEParser parses split chunks and skips DONE', () => {
  const p = new SSEParser();
  const a = p.push(Buffer.from('data: {"id":"x","choices":[{"delta":{"content":"你"}}]}\n\n'));
  assert.equal(a.length, 1);
  assert.equal(a[0].choices[0].delta.content, '你');
  const b = p.push(Buffer.from('data: {"id":"x","choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n'));
  assert.equal(b.length, 1);
  assert.equal(b[0].choices[0].delta.content, '好');
  assert.deepEqual(p.push(Buffer.from('')), []);
});

test('SSEParser ignores malformed JSON lines', () => {
  const p = new SSEParser();
  const out = p.push(Buffer.from('data: not-json\n\ndata: {"a":1}\n\n'));
  assert.deepEqual(out, [{ a: 1 }]);
});

test('ChatAggregator aggregates content, reasoning and tool calls', () => {
  const agg = new ChatAggregator();
  agg.addChunk({ id: 'c1', model: 'm', created: 1, choices: [{ index: 0, delta: { role: 'assistant', content: 'He' } }] });
  agg.addChunk({ id: 'c1', model: 'm', created: 1, choices: [{ index: 0, delta: { content: 'llo', reasoning_content: 'think' } }] });
  agg.addChunk({
    choices: [{
      index: 0,
      delta: {
        tool_calls: [
          { index: 0, id: 'call_1', type: 'function', function: { name: 'get', arguments: '{"a"' } },
          { index: 0, function: { arguments: ':1}' } },
        ],
      },
      finish_reason: 'tool_calls',
    }],
  });
  const done = agg.toCompletion('fallback');
  assert.equal(done.id, 'c1');
  assert.equal(done.choices[0].message.content, 'Hello');
  assert.equal(done.choices[0].message.reasoning_content, 'think');
  assert.equal(done.choices[0].message.tool_calls[0].function.arguments, '{"a":1}');
  assert.equal(done.choices[0].finish_reason, 'tool_calls');
});

test('ChatAggregator produces empty choice when nothing was added', () => {
  const done = new ChatAggregator().toCompletion('m');
  assert.equal(done.model, 'm');
  assert.equal(done.choices[0].message.content, '');
});

test('usageTokens normalizes OpenAI token fields', () => {
  const u = usageTokens({
    prompt_tokens: 10,
    completion_tokens: 20,
    prompt_cache_hit_tokens: 3,
    prompt_cache_miss_tokens: 7,
  });
  assert.equal(u.tokensIn, 10);
  assert.equal(u.tokensOut, 20);
  assert.equal(u.cacheHit, 3);
  assert.equal(u.cacheMiss, 7);
  assert.deepEqual(usageTokens(null), { tokensIn: 0, tokensOut: 0, cacheHit: 0, cacheMiss: 0 });
});

test('usageCredit tolerates missing credit info', () => {
  assert.equal(usageCredit(null), null);
  assert.equal(typeof usageCredit, 'function');
});
