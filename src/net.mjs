import https from 'node:https';
import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import dns from 'node:dns';
import { ProxyAgent, Socks5ProxyAgent, fetch as undiciFetch } from 'undici';
import WS from 'ws';
import { log } from './util.mjs';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);
const CONNECT_TIMEOUT_MS = 15000;
const dispatchers = new Map();
const tunnelAgents = new Map();

export function normalizeProxyUrl(raw) {
  const text = String(raw || '').trim();
  if (!text || text === 'direct') return '';
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  try {
    const u = new URL(candidate);
    if (!u.hostname) return '';
    const scheme = u.protocol.replace(':', '').toLowerCase();
    if (!['http', 'https', 'socks5', 'socks5h', 'socks'].includes(scheme)) return '';
    return u.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

function hostMatchesNoProxy(host, noProxy) {
  const rules = String(noProxy || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return false;
  const plain = host.toLowerCase();
  for (const rule of rules) {
    if (rule === '*') return true;
    const value = rule.replace(/^\./u, '');
    if (plain === value || plain.endsWith(`.${value}`)) return true;
  }
  return false;
}

export function dispatcherFor(proxyUrl) {
  const url = normalizeProxyUrl(proxyUrl);
  if (!url) return undefined;
  const hit = dispatchers.get(url);
  if (hit) return hit;
  const parsed = new URL(url);
  const scheme = parsed.protocol.replace(':', '').toLowerCase();
  let agent;
  if (scheme === 'socks5' || scheme === 'socks5h' || scheme === 'socks') {
    // undici's Socks5ProxyAgent always sends the hostname to the proxy (remote
    // resolution), which matches socks5h semantics and works well for socks5 too.
    agent = new Socks5ProxyAgent(url.replace(/^socks5h:/i, 'socks5:').replace(/^socks:/i, 'socks5:'));
  } else {
    agent = new ProxyAgent(url);
  }
  dispatchers.set(url, agent);
  return agent;
}

/** Return a fetch implementation bound to the given proxy (empty = direct). */
export function createFetchFor(proxyUrl, options = {}) {
  const url = normalizeProxyUrl(proxyUrl);
  if (!url) return (input, init = {}) => undiciFetch(input, init);
  const dispatcher = dispatcherFor(url);
  const noProxy = options.noProxy ?? (process.env.NO_PROXY ?? process.env.no_proxy ?? '');
  return async function proxyFetch(input, init = {}) {
    const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    let host = '';
    try {
      host = new URL(target).hostname;
    } catch {}
    if (host && (LOCAL_HOSTS.has(host) || hostMatchesNoProxy(host, noProxy))) {
      return undiciFetch(input, init);
    }
    return undiciFetch(input, { ...init, dispatcher });
  };
}

// ---------------------------------------------------------------------------
// CONNECT / SOCKS5 tunnel sockets used by ws for proxy-bound WebSockets.
// ---------------------------------------------------------------------------
function parseProxyUrl(url) {
  const u = new URL(url);
  const scheme = u.protocol.replace(':', '').toLowerCase();
  return {
    scheme: scheme === 'socks' ? 'socks5' : scheme,
    host: u.hostname,
    port: Number(u.port) || (scheme === 'http' ? 80 : scheme === 'https' ? 443 : 1080),
    username: u.username ? decodeURIComponent(u.username) : '',
    password: u.password ? decodeURIComponent(u.password) : '',
  };
}

function basicAuth(p) {
  if (!p.username) return '';
  return 'Basic ' + Buffer.from(`${p.username}:${p.password || ''}`).toString('base64');
}

function httpConnect(p, host, port, cb) {
  const isHttps = p.scheme === 'https';
  const headers = { Host: `${host}:${port}`, 'Proxy-Connection': 'keep-alive' };
  if (p.username) headers['Proxy-Authorization'] = basicAuth(p);
  const mod = isHttps ? https : http;
  const req = mod.request({
    host: p.host,
    port: p.port,
    method: 'CONNECT',
    path: `${host}:${port}`,
    headers,
    servername: isHttps ? p.host : undefined,
    rejectUnauthorized: true,
    agent: false,
  });
  let settled = false;
  const finish = (err, socket) => {
    if (settled) return;
    settled = true;
    cb(err, socket);
  };
  req.setTimeout(CONNECT_TIMEOUT_MS, () => req.destroy(new Error('代理握手超时')));
  req.on('connect', (res, socket) => {
    req.setTimeout(0);
    if (res.statusCode !== 200) {
      socket.destroy();
      return finish(new Error(`代理 CONNECT 被拒绝(HTTP ${res.statusCode})`));
    }
    finish(null, socket);
  });
  req.on('error', (e) => finish(e));
  req.end();
}

function readExact(socket, n, cb) {
  let buf = Buffer.alloc(0);
  function onData(c) {
    buf = Buffer.concat([buf, c]);
    if (buf.length >= n) {
      socket.removeListener('data', onData);
      socket.pause();
      const out = buf.subarray(0, n);
      const rest = buf.subarray(n);
      if (rest.length) socket.unshift(rest);
      cb(null, out);
    }
  }
  socket.on('data', onData);
  socket.once('error', (e) => cb(e));
  socket.resume();
}

function expandIPv6(addr) {
  const [head, tail] = addr.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const fill = new Array(8 - h.length - t.length).fill('0');
  return [...h, ...fill, ...t];
}

function socks5Connect(p, host, port, cb) {
  const resolveRemote = p.scheme === 'socks5h';
  const socket = net.connect({ host: p.host, port: p.port });
  let done = false;
  const finish = (err, sock) => {
    if (done) return;
    done = true;
    cb(err, sock);
  };
  socket.setTimeout(CONNECT_TIMEOUT_MS, () => socket.destroy(new Error('SOCKS5 代理连接超时')));
  socket.once('error', (e) => finish(e));
  socket.once('connect', () => {
    const methods = p.username ? [0x00, 0x02] : [0x00];
    socket.write(Buffer.from([0x05, methods.length, ...methods]));
    readExact(socket, 2, (err, head) => {
      if (err) return finish(err);
      if (head[0] !== 0x05) return finish(new Error('SOCKS5 响应版本错误'));
      const method = head[1];
      if (method === 0x02) {
        if (!p.username) return finish(new Error('SOCKS5 要求用户名密码'));
        const u = Buffer.from(p.username);
        const pw = Buffer.from(p.password || '');
        socket.write(Buffer.concat([Buffer.from([0x01, u.length]), u, Buffer.from([pw.length]), pw]));
        readExact(socket, 2, (e2, h2) => {
          if (e2) return finish(e2);
          if (h2[1] !== 0x00) return finish(new Error('SOCKS5 用户名密码错误'));
          sendRequest();
        });
      } else if (method === 0x00) {
        sendRequest();
      } else {
        finish(new Error('SOCKS5 没有可接受的认证方式'));
      }
    });
    function sendRequest() {
      const send = (addrBuf, atyp) => {
        const portBuf = Buffer.from([(port >> 8) & 0xff, port & 0xff]);
        socket.write(Buffer.concat([Buffer.from([0x05, 0x01, 0x00, atyp]), addrBuf, portBuf]));
        readExact(socket, 4, (e, r) => {
          if (e) return finish(e);
          if (r[0] !== 0x05 || r[1] !== 0x00) return finish(new Error('SOCKS5 CONNECT 失败(code=' + r[1] + ')'));
          const atyp2 = r[3];
          if (atyp2 === 0x03) {
            readExact(socket, 1, (e3, l) => {
              if (e3) return finish(e3);
              readExact(socket, l[0] + 2, (e4) => {
                if (e4) return finish(e4);
                socket.setTimeout(0);
                finish(null, socket);
              });
            });
          } else {
            const len = atyp2 === 0x01 ? 4 : 16;
            readExact(socket, len + 2, (e3) => {
              if (e3) return finish(e3);
              socket.setTimeout(0);
              finish(null, socket);
            });
          }
        });
      };
      if (resolveRemote) {
        const b = Buffer.from(host);
        send(Buffer.concat([Buffer.from([b.length]), b]), 0x03);
        return;
      }
      dns.lookup(host, { family: 0 }, (err, address, family) => {
        if (err) return finish(err);
        if (family === 6) {
          const buf = Buffer.alloc(16);
          try {
            const expanded = address.includes('::') ? expandIPv6(address) : address.split(':');
            expanded.forEach((h, i) => buf.writeUInt16BE(parseInt(h, 16), i * 2));
          } catch {
            return finish(new Error('SOCKS5 IPv6 目标解析失败'));
          }
          send(buf, 0x04);
        } else {
          send(Buffer.from(address.split('.').map(Number)), 0x01);
        }
      });
    }
  });
}

/**
 * https.Agent that tunnels connections through HTTP CONNECT or SOCKS5.
 * Used by `ws` for proxy-bound WebSockets (wss://).
 */
class TunnelAgent extends https.Agent {
  constructor(proxyUrl) {
    super({ keepAlive: false, maxSockets: 32 });
    this.proxy = parseProxyUrl(proxyUrl);
  }

  createConnection(options, cb) {
    const host = options.host || options.hostname;
    const port = Number(options.port) || 443;
    let settled = false;
    let timer = null;
    const done = (err, socket) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      timer = null;
      if (err) cb(err);
      else cb(null, socket);
    };
    timer = setTimeout(() => done(new Error('代理 TLS 连接超时')), CONNECT_TIMEOUT_MS);
    timer.unref?.();
    const onSocket = (err, socket) => {
      if (err) return done(err);
      const tlsSocket = tls.connect({
        socket,
        servername: options.servername || host,
        rejectUnauthorized: true,
      });
      tlsSocket.setTimeout(CONNECT_TIMEOUT_MS, () => tlsSocket.destroy(new Error('代理 TLS 握手超时')));
      tlsSocket.once('error', (e) => done(e));
      tlsSocket.once('secureConnect', () => {
        tlsSocket.setTimeout(0);
        done(null, tlsSocket);
      });
    };
    if (this.proxy.scheme === 'socks5' || this.proxy.scheme === 'socks5h') {
      socks5Connect(this.proxy, host, port, onSocket);
    } else {
      httpConnect(this.proxy, host, port, onSocket);
    }
  }
}

function tunnelAgentFor(proxyUrl) {
  const url = normalizeProxyUrl(proxyUrl);
  if (!url) return null;
  let agent = tunnelAgents.get(url);
  if (!agent) {
    agent = new TunnelAgent(url);
    tunnelAgents.set(url, agent);
  }
  return agent;
}

/**
 * Return a WebSocket implementation bound to one proxy. The returned class has
 * the same surface as globalThis.WebSocket (addEventListener / send / close),
 * which the Capy modules rely on.
 *
 * Always use the `ws` package, never Node's built-in WebSocket: the Capy modules
 * pass custom handshake headers (origin / user-agent / authorization) which the
 * built-in implementation silently drops (it only understands subprotocols),
 * breaking the realtime channel and headless device tunnel.
 */
export function createWebSocketFor(proxyUrl) {
  const url = normalizeProxyUrl(proxyUrl);
  const agent = url ? tunnelAgentFor(url) : undefined;
  return class ProxyWebSocket extends WS {
    constructor(address, options) {
      super(address, { ...(options || {}), ...(agent ? { agent } : {}) });
      this.binaryType = 'arraybuffer';
    }
  };
}

export { WS, undiciFetch, ProxyAgent, Socks5ProxyAgent, log };
