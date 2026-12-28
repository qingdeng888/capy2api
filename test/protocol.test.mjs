import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatRequest, encodeChatStream, encodeToolCallCompletion, encodeToolCallStream } from '../src/capy/protocol/openai.mjs';
import { parseResponsesRequest } from '../src/capy/protocol/responses.mjs';
import { sniffToolPrefix, sniffToolStream } from '../src/capy/application/tool-sniff.mjs';

test('parseChatRequest normalizes messages and tools', () => {
  const req = parseChatRequest({
    model: 'm',
    messages: [{ role: 'user', content: 'hi' }],
    tools: [{ type: 'function', function: { name: 'get', description: 'd', parameters: { type: 'object' } } }],
    stream: true,
  });
  assert.equal(req.model, 'm');
  assert.equal(req.stream, true);
  assert.equal(req.tools.length, 1);
  assert.equal(req.tools[0].function.name, 'get');
});

test('parseChatRequest rejects missing/invalid messages', () => {
  assert.throws(() => parseChatRequest({ model: 'm', messages: [] }), /messages/);
  assert.throws(() => parseChatRequest({ model: 'm' }), /messages/);
  assert.throws(() => parseChatRequest({ messages: [{ role: 'user', content: 'hi' }] }), /model/);
});

test('parseResponsesRequest converts input and tools', () => {
  const req = parseResponsesRequest({
    model: 'm',
    input: 'hello',
    tools: [{ type: 'function', name: 'get', parameters: { type: 'object' } }],
    previous_response_id: 'resp_1',
  });
  assert.equal(req.model, 'm');
  assert.equal(req.messages[0].content, 'hello');
  assert.equal(req.tools[0].function.name, 'get');
  assert.equal(req.previousResponseId, 'resp_1');
});

async function* events(list) {
  for (const e of list) yield e;
}

test('sniffToolPrefix detects tool envelope', async () => {
  const ev = events([{ type: 'delta', text: '{"tool_calls":[{"name":"get","arguments":{"a":1}}]}' }, { type: 'done' }]);
  const r = await sniffToolPrefix(ev, ['get']);
  assert.equal(r.kind, 'tool');
  assert.equal(r.calls[0].name, 'get');
  assert.equal(r.calls[0].arguments, '{"a":1}');
});

test('sniffToolPrefix falls back to text for ordinary output', async () => {
  const ev = events([{ type: 'delta', text: 'hello' }, { type: 'delta', text: ' world' }, { type: 'done' }]);
  const r = await sniffToolPrefix(ev, ['get']);
  assert.equal(r.kind, 'text');
  const chunks = [];
  for await (const e of r.events) chunks.push(e);
  assert.equal(chunks.filter((e) => e.type === 'delta').map((e) => e.text).join(''), 'hello world');
});

test('sniffToolStream emits tool event for tool envelope', async () => {
  const ev = events([{ type: 'delta', text: '{"tool_calls":[{"name":"get","arguments":{}}]}' }, { type: 'done' }]);
  const out = [];
  for await (const e of sniffToolStream(ev, ['get'])) out.push(e);
  assert.ok(out.some((e) => e.type === 'tool' && e.calls[0].name === 'get'));
});

test('encodeChatStream writes SSE deltas and DONE', async () => {
  const meta = { id: 'c1', model: 'm', created: 1 };
  const resp = encodeChatStream(events([{ type: 'delta', text: 'hi' }, { type: 'done' }]), meta);
  const text = await resp.text();
  assert.match(text, /"content":"hi"/);
  assert.match(text, /data: \[DONE\]/);
});

test('encodeToolCallCompletion / Stream produce OpenAI tool_calls shape', async () => {
  const calls = [{ id: 'call_1', name: 'get', arguments: '{"a":1}' }];
  const resp = encodeToolCallCompletion('c', 'm', 1, calls, { promptTokens: 1, completionTokens: 2 });
  const json = await resp.json();
  assert.equal(json.choices[0].finish_reason, 'tool_calls');
  assert.equal(json.choices[0].message.tool_calls[0].function.name, 'get');

  const sresp = encodeToolCallStream({ id: 'c', model: 'm', created: 1 }, calls);
  const stext = await sresp.text();
  assert.match(stext, /"tool_calls"/);
  assert.match(stext, /data: \[DONE\]/);
});
