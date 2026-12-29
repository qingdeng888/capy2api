import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isJamId,
  activityTimeOfJam,
  expiredJamIds,
  accountKeyFor,
} from '../src/thread-janitor.mjs';
import { CapyAppClient } from '../src/capy/adapters/capy/app-client.mjs';

const NOW = Date.parse('2026-12-29T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;

test('isJamId only accepts safe upstream jam ids', () => {
  assert.equal(isJamId('jam_01MAYABC'), true);
  assert.equal(isJamId(' ../etc '), false);
  assert.equal(isJamId('jam_'), false);
  assert.equal(isJamId(''), false);
});

test('activityTimeOfJam uses the latest activity field in order', () => {
  assert.equal(
    activityTimeOfJam({ sortActivityAt: '2026-12-29T10:00:00.000Z', updatedAt: '2026-12-29T11:00:00.000Z' }),
    Date.parse('2026-12-29T10:00:00.000Z'),
  );
  assert.equal(activityTimeOfJam({ createdAt: '2026-12-29T09:00:00Z' }), Date.parse('2026-12-29T09:00:00Z'));
  assert.equal(activityTimeOfJam({}), 0);
});

test('expiredJamIds returns only threads idle past the TTL', () => {
  const items = [
    { id: 'jam_ACTIVE', userId: 'u1', sortActivityAt: new Date(NOW - 10 * 60 * 1000).toISOString() },
    { id: 'jam_OLD', userId: 'u1', sortActivityAt: new Date(NOW - 3 * HOUR).toISOString() },
    { id: 'jam_NO_TIME', userId: 'u1' },
    { id: 'jam_OTHER_USER', userId: 'u2', sortActivityAt: new Date(NOW - 5 * HOUR).toISOString() },
    { id: 'not-a-jam', userId: 'u1', sortActivityAt: new Date(NOW - 5 * HOUR).toISOString() },
  ];
  assert.deepEqual(
    expiredJamIds(items, { now: NOW, ttlMs: 2 * HOUR, ownedUid: 'u1' }),
    ['jam_OLD'],
  );
  assert.deepEqual(
    expiredJamIds(items, { now: NOW, ttlMs: 2 * HOUR }),
    ['jam_OLD', 'jam_OTHER_USER'],
  );
  assert.deepEqual(
    expiredJamIds(items, { now: NOW, ttlMs: 2 * HOUR, skipIds: new Set(['jam_OLD']) }),
    ['jam_OTHER_USER'],
  );
});

test('accountKeyFor matches the session conversation account key', () => {
  assert.equal(accountKeyFor({ uid: 'user_1', orgId: 'org_1', name: 'foo' }), 'user_1@org_1');
  assert.equal(accountKeyFor({ name: 'foo', orgId: 'org_1' }), 'foo@org_1');
});

test('CapyAppClient.listJams builds the paginated GET route', async () => {
  const client = new CapyAppClient();
  const calls = [];
  client.json = async (jwt, route, init, extra, retry, clientId) => {
    calls.push({ jwt, route, init, clientId });
    return { items: [{ id: 'jam_1' }], cursor: 'next-cursor' };
  };
  const result = await client.listJams('jwt', 'org_1', { limit: 50, cursor: 'cur_1', clientId: 'client_1' });
  assert.deepEqual(result, { items: [{ id: 'jam_1' }], cursor: 'next-cursor' });
  assert.equal(calls[0].route, '/orgs/org_1/jams?limit=50&cursor=cur_1');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].clientId, 'client_1');
});

test('CapyAppClient.deleteJams dedupes ids and posts to /jams/delete', async () => {
  const client = new CapyAppClient();
  const calls = [];
  client.json = async (jwt, route, init, extra, retry, clientId) => {
    calls.push({ jwt, route, init, clientId });
    return { outcomes: [{ jamId: 'jam_1', outcome: 'ok' }] };
  };
  const outcomes = await client.deleteJams('jwt', 'org_1', ['jam_1', ' jam_1 ', ''], undefined, 'client_1');
  assert.deepEqual(outcomes, [{ jamId: 'jam_1', outcome: 'ok' }]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].route, '/orgs/org_1/jams/delete');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), { jamIds: ['jam_1'] });
});
