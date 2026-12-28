import test from 'node:test';
import assert from 'node:assert/strict';
import { stripEntry } from '../src/proxy-pool.mjs';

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
