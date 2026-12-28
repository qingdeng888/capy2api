import test from 'node:test';
import assert from 'node:assert/strict';
import { fromCredential, credentialMatches, toExportJson, normalizeAccount, publicView } from '../src/account.mjs';

test('fromCredential accepts internal capy2api shape', () => {
  const acc = fromCredential({ clientJwt: 'jwt', sessionId: 'sess', orgId: 'org', uid: 'u1', name: 'A' });
  assert.ok(acc);
  assert.equal(acc.clientJwt, 'jwt');
  assert.equal(acc.sessionId, 'sess');
  assert.equal(acc.orgId, 'org');
  assert.equal(acc.uid, 'u1');
  assert.equal(acc.name, 'A');
  assert.equal(acc.status, 'active');
});

test('fromCredential accepts magpie auth record with refresh JSON', () => {
  const acc = fromCredential({
    type: 'oauth',
    access: 'api-key',
    refresh: JSON.stringify({ clientJwt: 'jwt2', sessionId: 'sess2', orgId: 'org2', userId: 'u2', clientId: 'cid2' }),
    metadata: { name: 'Magpie', source: 'cookie', orgId: 'org2', clientId: 'cid2' },
  });
  assert.ok(acc);
  assert.equal(acc.apiKey, 'api-key');
  assert.equal(acc.clientJwt, 'jwt2');
  assert.equal(acc.sessionId, 'sess2');
  assert.equal(acc.orgId, 'org2');
  assert.equal(acc.uid, 'u2');
  assert.equal(acc.name, 'Magpie');
});

test('fromCredential accepts snake_case fields', () => {
  const acc = fromCredential({ client_jwt: 'j', session_id: 's', org_id: 'o', user_id: 'u' });
  assert.ok(acc);
  assert.equal(acc.clientJwt, 'j');
  assert.equal(acc.sessionId, 's');
  assert.equal(acc.orgId, 'o');
  assert.equal(acc.uid, 'u');
});

test('fromCredential rejects incomplete or invalid input', () => {
  assert.equal(fromCredential(null), null);
  assert.equal(fromCredential([]), null);
  assert.equal(fromCredential({ clientJwt: 'j' }), null);
  assert.equal(fromCredential({ sessionId: 's' }), null);
});

test('credentialMatches detects same identity', () => {
  const a = fromCredential({ clientJwt: 'j1', sessionId: 's1', orgId: 'o1', uid: 'u1' });
  const same = fromCredential({ clientJwt: 'j2', sessionId: 's2', orgId: 'o1', uid: 'u1' });
  const other = fromCredential({ clientJwt: 'j1', sessionId: 's1', orgId: 'o2', uid: 'u2' });
  assert.equal(credentialMatches(a, same), true);
  assert.equal(credentialMatches(a, other), true); // same clientJwt
});

test('toExportJson round-trips credentials', () => {
  const acc = fromCredential({ clientJwt: 'j', sessionId: 's', orgId: 'o', uid: 'u', name: 'X' });
  const exported = toExportJson(acc);
  const again = fromCredential(exported);
  assert.equal(again.clientJwt, 'j');
  assert.equal(again.sessionId, 's');
  assert.equal(again.orgId, 'o');
  assert.equal(again.name, 'X');
});

test('normalizeAccount fills defaults without throwing on nulls', () => {
  const a = normalizeAccount({});
  assert.ok(a.id);
  assert.equal(a.name, '未命名账号');
  assert.equal(a.status, 'active');
  assert.equal(a.proxyMode, 'direct');
  assert.ok(a.stats);
  assert.equal(publicView(a).hasApiKey, false);
});
