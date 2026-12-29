import test from 'node:test';
import assert from 'node:assert/strict';

process.env.CAPY2API_DATA_DIR = process.env.CAPY2API_DATA_DIR || `/tmp/capy2api-pool-test-${process.pid}`;
process.env.CAPY2API_MAX_CONCURRENT_PER_ACCOUNT = '2';

const { store } = await import('../src/store.mjs');
const pool = await import('../src/account-pool.mjs');

store.load();

function setAccounts(list) {
  const d = store.get();
  d.accounts = list.map((a) => ({
    id: a.id,
    name: a.name || a.id,
    status: a.status || 'active',
    cooldownUntil: a.cooldownUntil || 0,
    lastReason: '',
    orgId: 'org',
    apiKey: 'key',
  }));
  d.settings.strategy = 'round_robin';
  d.currentIdx = 0;
}

test('in-flight counters increment and decrement per account', () => {
  assert.equal(pool.inFlightOf('acc_x'), 0);
  assert.equal(pool.beginAccountRequest('acc_x'), 1);
  assert.equal(pool.beginAccountRequest('acc_x'), 2);
  assert.equal(pool.inFlightOf('acc_x'), 2);
  assert.equal(pool.endAccountRequest('acc_x'), 1);
  assert.equal(pool.inFlightOf('acc_x'), 1);
  assert.equal(pool.endAccountRequest('acc_x'), 0);
  assert.equal(pool.endAccountRequest('acc_x'), 0);
  assert.equal(pool.inFlightOf('acc_x'), 0);
});

test('preferred account and sticky session win over load balancing', () => {
  setAccounts([{ id: 'acc_a' }, { id: 'acc_b' }]);
  pool.beginAccountRequest('acc_a');
  pool.beginAccountRequest('acc_a');
  const preferred = pool.pickAccount(new Set(), { preferredAccountId: 'acc_a' });
  assert.equal(preferred.id, 'acc_a');

  const first = pool.pickAccount(new Set(), { sessionKey: 'session-1' });
  assert.ok(first);
  pool.beginAccountRequest(first.id);
  pool.beginAccountRequest(first.id);
  const again = pool.pickAccount(new Set(), { sessionKey: 'session-1' });
  assert.equal(again.id, first.id);
  pool.endAccountRequest(first.id);
  pool.endAccountRequest(first.id);
  pool.endAccountRequest('acc_a');
  pool.endAccountRequest('acc_a');
});

test('pickAccount prefers the account with the fewest in-flight requests', () => {
  setAccounts([{ id: 'acc_a' }, { id: 'acc_b' }]);
  pool.beginAccountRequest('acc_a');
  const picked = pool.pickAccount(new Set());
  assert.equal(picked.id, 'acc_b');
  pool.endAccountRequest('acc_a');
});

test('round-robin rotates ties between equally loaded accounts', () => {
  setAccounts([{ id: 'acc_a' }, { id: 'acc_b' }]);
  const a = pool.pickAccount(new Set());
  const b = pool.pickAccount(new Set());
  assert.equal(a.id, 'acc_a');
  assert.equal(b.id, 'acc_b');
});

test('account at concurrency cap is skipped when another has capacity', () => {
  setAccounts([{ id: 'acc_a' }, { id: 'acc_b' }]);
  pool.beginAccountRequest('acc_a');
  pool.beginAccountRequest('acc_a');
  const picked = pool.pickAccount(new Set());
  assert.equal(picked.id, 'acc_b');
  // Both over cap: still returns the least-loaded account instead of null.
  pool.beginAccountRequest('acc_b');
  pool.beginAccountRequest('acc_b');
  const overloaded = pool.pickAccount(new Set());
  assert.ok(overloaded);
  assert.ok(['acc_a', 'acc_b'].includes(overloaded.id));
  for (let i = 0; i < 2; i++) {
    pool.endAccountRequest('acc_a');
    pool.endAccountRequest('acc_b');
  }
});

test('excluded accounts are skipped', () => {
  setAccounts([{ id: 'acc_a' }, { id: 'acc_b' }]);
  const picked = pool.pickAccount(new Set(['acc_a']));
  assert.equal(picked.id, 'acc_b');
  assert.equal(pool.pickAccount(new Set(['acc_a', 'acc_b'])), null);
});

test('all accounts cooling falls back to the earliest recovering account', () => {
  const now = Date.now();
  setAccounts([
    { id: 'acc_slow', status: 'cooldown', cooldownUntil: now + 60_000 },
    { id: 'acc_fast', status: 'cooldown', cooldownUntil: now + 10_000 },
  ]);
  assert.equal(pool.pickAccount(new Set()).id, 'acc_fast');
  // If the earliest one is excluded, try the next.
  assert.equal(pool.pickAccount(new Set(['acc_fast'])).id, 'acc_slow');
  // Disabled/expired accounts are never selected.
  setAccounts([{ id: 'acc_disabled', status: 'disabled' }, { id: 'acc_expired', status: 'expired' }]);
  assert.equal(pool.pickAccount(new Set()), null);
});

test('successful request clears cooldown', () => {
  setAccounts([{ id: 'acc_a' }]);
  const acc = pool.getRawAccounts()[0];
  pool.markCooldown(acc, 'rate limited', 60_000);
  assert.equal(acc.status, 'cooldown');
  pool.recordResult(acc, { success: true });
  assert.equal(acc.status, 'active');
  assert.equal(acc.cooldownUntil, 0);
  assert.equal(acc.lastReason, '');
});
