import test from 'node:test';
import assert from 'node:assert/strict';

process.env.CAPY2API_DATA_DIR = process.env.CAPY2API_DATA_DIR || `/tmp/capy2api-test-${process.pid}`;

const { store } = await import('../src/store.mjs');
const sticky = await import('../src/sticky.mjs');

store.load();

test('keyFor derives deterministic keys from same conversation', () => {
  const a = sticky.keyFor({ keyId: 'k1', model: 'm', headers: {}, body: { messages: [{ role: 'user', content: 'hi' }] } });
  const b = sticky.keyFor({ keyId: 'k1', model: 'm', headers: {}, body: { messages: [{ role: 'user', content: 'hi' }] } });
  const c = sticky.keyFor({ keyId: 'k1', model: 'm', headers: {}, body: { messages: [{ role: 'user', content: 'other' }] } });
  assert.ok(a);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('keyFor prefers prompt_cache_key and session headers', () => {
  const pc = sticky.keyFor({ keyId: 'k1', model: 'm', headers: {}, body: { prompt_cache_key: 'p1' } });
  const ih = sticky.keyFor({ keyId: 'k1', model: 'm', headers: { 'x-session-id': 'p1' }, body: {} });
  assert.ok(pc);
  assert.ok(ih);
  assert.notEqual(pc, ih);
});

test('bind/get/touch/forget manage sticky bindings', () => {
  const key = sticky.keyFor({ keyId: 'k1', model: 'm', headers: { 'x-session-id': 'sess-1' }, body: {} });
  sticky.bind(key, 'acc_1');
  assert.equal(sticky.get(key), 'acc_1');
  sticky.touch(key);
  assert.equal(sticky.get(key), 'acc_1');
  sticky.forget(key, 'acc_1');
  assert.equal(sticky.get(key), '');
});

test('keyFor returns empty when disabled', () => {
  store.get().settings.stickyEnabled = false;
  assert.equal(sticky.keyFor({ keyId: 'k1', model: 'm', headers: { 'x-session-id': 's' }, body: {} }), '');
  store.get().settings.stickyEnabled = true;
});
