import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeChatStream } from '../src/capy/protocol/openai.mjs';
import { encodeResponsesStream } from '../src/capy/protocol/responses.mjs';

function delayedEvents(delayMs, list) {
  return (async function* () {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    for (const event of list) yield event;
  })();
}

test('encodeChatStream emits a keepalive chunk while upstream is silent', async () => {
  const meta = { id: 'c1', model: 'm', created: 1, heartbeatMs: 20 };
  const resp = encodeChatStream(delayedEvents(70, [{ type: 'delta', text: 'hi' }, { type: 'done' }]), meta);
  const text = await resp.text();
  const heartbeats = text.split('\n\n').filter((line) => line.includes('"reasoning_content":"\u200b"'));
  assert.ok(heartbeats.length >= 1, 'expected at least one keepalive chunk');
  assert.match(text, /"content":"hi"/);
  assert.match(text, /data: \[DONE\]/);
});

test('encodeChatStream sends no heartbeat when the upstream is not idle', async () => {
  const meta = { id: 'c1', model: 'm', created: 1 };
  const resp = encodeChatStream(delayedEvents(0, [{ type: 'delta', text: 'fast' }, { type: 'done' }]), meta);
  const text = await resp.text();
  assert.ok(!text.includes('\u200b'));
  assert.match(text, /"content":"fast"/);
});

test('encodeResponsesStream emits a reasoning keepalive while upstream is silent', async () => {
  const meta = { id: 'resp_1', model: 'm', created: 1, heartbeatMs: 20 };
  const resp = encodeResponsesStream(delayedEvents(70, [{ type: 'delta', text: 'hi' }, { type: 'done' }]), meta);
  const text = await resp.text();
  assert.match(text, /event: response\.reasoning_summary_text\.delta/);
  assert.ok(text.includes('\u200b'));
  assert.match(text, /response\.completed/);
});
