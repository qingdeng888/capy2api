import test from 'node:test';
import assert from 'node:assert/strict';
import { stripEntry, selectProxy } from '../src/proxy-pool.mjs';

test('stripEntry accepts http/https/socks5 and adds http scheme', () => {
  assert.equal(stripEntry('http://127.0.0.1:8888').url, 'http://127.0.0.1:8888');
  assert.equal(stripEntry('socks5://u:p@host:1080').url, 'socks5://u:p@host:1080');
  assert.equal(stripEntry('host:8080').url, 'http://host:8080');
  assert.equal(stripEntry('https://p.example.com/').url, 'https://p.example.com');
});

test('stripEntry handles comments, pool tags and direct', () => {
  assert.equal(stripEntry('# comment'), null);
  assert.equal(stripEntry(''), null);
  assert.deepEqual(stripEntry('direct'), { url: 'direct', pool: false });
  assert.deepEqual(stripEntry('pool+http://b:2'), { url: 'http://b:2', pool: true });
  assert.deepEqual(stripEntry('http://c:3#pool'), { url: 'http://c:3', pool: true });
  assert.deepEqual(stripEntry('http://a:1 # note'), { url: 'http://a:1', pool: false });
});

test('stripEntry rejects unsupported schemes and garbage', () => {
  assert.throws(() => stripEntry('ftp://a:21'), /不支持的代理协议/);
  assert.throws(() => stripEntry('http://'), /非法代理地址/);
});

const P1 = { id: 'p1', url: 'http://a:1', enabled: true, pool: false };
const P2 = { id: 'p2', url: 'http://b:2', enabled: true, pool: false };

test('selectProxy direct uses no proxy', () => {
  assert.equal(selectProxy({ proxyMode: 'direct' }, [P1, P2]).proxy, null);
});

test('selectProxy bind returns the explicitly chosen proxy', () => {
  const acc = { id: 'acc_1', proxyMode: 'bind', proxyId: 'p2' };
  assert.equal(selectProxy(acc, [P1, P2]).proxy, P2);
});

test('selectProxy bind fails loudly when the chosen proxy is missing or skipped', () => {
  assert.throws(
    () => selectProxy({ proxyMode: 'bind', proxyId: 'gone' }, [P1, P2]),
    /固定代理不存在或已停用/,
  );
  assert.throws(
    () => selectProxy({ proxyMode: 'bind', proxyId: 'p2' }, [P1, P2], { exclude: new Set(['p2']) }),
    /不会自动切换到其它代理/,
  );
});

test('selectProxy auto is stable per account and skips excluded proxies', () => {
  const acc = { id: 'acc_1', proxyMode: 'auto' };
  const first = selectProxy(acc, [P1, P2]).proxy;
  assert.equal(selectProxy(acc, [P1, P2]).proxy, first);
  assert.notEqual(selectProxy(acc, [P1, P2], { exclude: new Set([first.id]) }).proxy, first);
});

test('selectProxy rotate always returns a proxy and advances the cursor', () => {
  const acc = { id: 'acc_1', proxyMode: 'rotate' };
  const a = selectProxy(acc, [P1, P2], { cursor: 0 });
  const b = selectProxy(acc, [P1, P2], { cursor: a.cursor });
  assert.equal(a.proxy, P1);
  assert.equal(b.proxy, P2);
});

test('selectProxy never falls back to direct when proxy modes have no enabled proxy', () => {
  for (const mode of ['auto', 'rotate', 'bind']) {
    assert.throws(() => selectProxy({ proxyMode: mode, proxyId: 'p1' }, []), /代理池没有可用代理/);
  }
});
