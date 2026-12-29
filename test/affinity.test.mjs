import test from 'node:test';
import assert from 'node:assert/strict';

process.env.CAPY2API_DATA_DIR = process.env.CAPY2API_DATA_DIR || `/tmp/capy2api-affinity-${process.pid}`;

const { sessionRouteKeyOf, ConversationRegistry } = await import('../src/capy/application/conversation.mjs');
const { store } = await import('../src/store.mjs');
const pool = await import('../src/account-pool.mjs');

const FP = 'route|ua';

test('sessionRouteKeyOf is stable for the same session and differs between sessions', () => {
  const a = sessionRouteKeyOf({ clientFingerprint: FP, sessionId: 'sess-1' }, []);
  const b = sessionRouteKeyOf({ clientFingerprint: FP, sessionId: 'sess-1' }, [{ role: 'user', content: 'later turn' }]);
  const c = sessionRouteKeyOf({ clientFingerprint: FP, sessionId: 'sess-2' }, []);
  assert.ok(a);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('sessionRouteKeyOf derives a stable key from the first user message when no session id is declared', () => {
  const first = { role: 'user', content: '帮我写一个页面' };
  const a = sessionRouteKeyOf({ clientFingerprint: FP }, [first]);
  const b = sessionRouteKeyOf({ clientFingerprint: FP }, [first, { role: 'assistant', content: '好' }, { role: 'user', content: '继续' }]);
  assert.ok(a);
  assert.equal(a, b);
});

test('sessionRouteKeyOf returns empty when only the client fingerprint is known', () => {
  assert.equal(sessionRouteKeyOf({ clientFingerprint: FP }, []), '');
  assert.equal(sessionRouteKeyOf({}, []), '');
});

test('thread bindings persist sessionKey and resolve by session key', () => {
  const docs = [];
  const memStore = {
    loadAll: () => docs,
    save: (owner, doc) => {
      const index = docs.findIndex((item) => item.accountKey === owner);
      if (index >= 0) docs[index] = { accountKey: owner, ...doc };
      else docs.push({ accountKey: owner, ...doc });
    },
    remove: (owner) => {
      const index = docs.findIndex((item) => item.accountKey === owner);
      if (index >= 0) docs.splice(index, 1);
    },
  };
  const now = 1_000_000;
  const reg = new ConversationRegistry({ store: memStore, now: () => now });
  reg.bind('k1', {
    jamId: 'jam_1',
    accountKey: 'u@o',
    orgId: 'o',
    sessionKey: 'route-key-1',
    lastUsed: now,
  });
  reg.bind('k2', {
    jamId: 'jam_2',
    accountKey: 'u@o',
    orgId: 'o',
    sessionKey: 'route-key-1',
    lastUsed: now - 10,
  });
  assert.equal(docs.length, 1);
  assert.equal(docs[0].entries.find((entry) => entry.key === 'k1').sessionKey, 'route-key-1');
  assert.equal(reg.findBySessionKey('route-key-1')[0].key, 'k1');

  const reloaded = new ConversationRegistry({ store: memStore, now: () => now });
  assert.equal(reloaded.findBySessionKey('route-key-1')[0].jamId, 'jam_1');
});

test('ownerOfResponse resolves the thread binding that owns a response id', () => {
  const reg = new ConversationRegistry({ store: undefined, now: () => 1_000_000 });
  const entry = reg.bind('k1', { jamId: 'jam_1', accountKey: 'u@o', orgId: 'o', lastUsed: 1_000_000 });
  reg.bindResponse('resp_1', entry);
  assert.equal(reg.ownerOfResponse('resp_1'), entry);
  assert.equal(reg.ownerOfResponse('resp_missing'), undefined);
});

function setupAccounts() {
  const d = store.get();
  d.accounts = [
    { id: 'acc_a', name: 'A', uid: 'user_a', orgId: 'org_1', status: 'active' },
    { id: 'acc_b', name: 'B', uid: 'user_b', orgId: 'org_1', status: 'active' },
  ];
  d.settings.strategy = 'round_robin';
  d.currentIdx = 0;
  return d;
}

test('pickAccount prefers the account from a persisted session binding', () => {
  setupAccounts();
  // Round robin would pick acc_a first; the persisted binding must win.
  const picked = pool.pickAccount(new Set(), { sessionKey: 'route-key-1', preferredAccountId: 'acc_b' });
  assert.equal(picked.id, 'acc_b');
  assert.equal(pool.pickAccount(new Set(), { sessionKey: 'route-key-1' }).id, 'acc_b');
});

test('pickAccount falls back to strategy when the preferred account is unavailable', () => {
  const d = setupAccounts();
  d.accounts[1].status = 'disabled';
  const picked = pool.pickAccount(new Set(), { sessionKey: 'route-key-2', preferredAccountId: 'acc_b' });
  assert.equal(picked.id, 'acc_a');
});
