import http from 'node:http';
import { cfg } from './src/config.mjs';
import { log, sendJSON, sendHTML, CORS_HEADERS } from './src/util.mjs';
import { store } from './src/store.mjs';
import * as pool from './src/account-pool.mjs';
import * as keys from './src/api-keys.mjs';
import * as aauth from './src/admin-auth.mjs';
import * as adminApi from './src/admin-api.mjs';
import * as adminHtml from './src/admin-html.mjs';
import * as openai from './src/openai-proxy.mjs';
import * as proxyPool from './src/proxy-pool.mjs';
import * as balance from './src/capy-service.mjs';
import { closeAllRuntimes, logger } from './src/capy-runtime.mjs';
import { startThreadJanitor, stopThreadJanitor } from './src/thread-janitor.mjs';
import { startAccountKeepalive, stopAccountKeepalive } from './src/account-keepalive.mjs';

function redirect(res, to) {
  res.writeHead(302, { Location: to, 'Content-Length': 0 });
  res.end();
}

function adminPages(req, res, p) {
  if (p === '/admin/login') {
    if (aauth.isAuthed(req)) redirect(res, '/admin');
    else sendHTML(res, 200, adminHtml.loginPage());
    return true;
  }
  if (p === '/admin') {
    if (aauth.isAuthed(req)) sendHTML(res, 200, adminHtml.adminPage());
    else redirect(res, '/admin/login');
    return true;
  }
  return false;
}

function preflight(res) {
  res.writeHead(204, {
    ...CORS_HEADERS,
    'Access-Control-Max-Age': '86400',
    'Content-Length': 0,
  });
  res.end();
}

function healthz(res, u) {
  const s = pool.summary();
  const liveness = u && u.searchParams.get('liveness') === '1';
  const ready = liveness ? true : s.active > 0;
  sendJSON(res, ready ? 200 : 503, {
    ok: ready,
    version: cfg.VERSION,
    liveness,
    uptimeMs: Math.floor(process.uptime() * 1000),
    accounts: { total: s.total, active: s.active, cooldown: s.cooldown, expired: s.expired, disabled: s.disabled },
    authEnabled: !keys.authDisabled(),
    adminReady: aauth.passwordConfigured(),
  });
}

const server = http.createServer(async (req, res) => {
  let u;
  try {
    u = new URL(req.url, 'http://localhost');
  } catch {
    return sendJSON(res, 400, { error: { message: '非法请求路径', type: 'invalid_request_error' } });
  }
  const p = u.pathname.replace(/\/+$/, '') || '/';
  try {
    if (req.method === 'OPTIONS') return preflight(res);
    if (await openai.handle(req, res, p)) return;
    if (await adminApi.handle(req, res, p, u)) return;
    if (adminPages(req, res, p)) return;
    if (p === '/healthz' || p === '/health') return healthz(res, u);
    if (p === '/') return redirect(res, '/admin');
    sendJSON(res, 404, { error: { message: '未知路径: ' + p, type: 'invalid_request_error' } });
  } catch (e) {
    log('request error:', req.method, p, e.stack || e.message);
    if (!res.headersSent) {
      sendJSON(res, 500, { error: { message: '内部错误: ' + e.message, type: 'api_error' } });
    } else {
      try {
        res.end();
      } catch {}
    }
  }
});

async function backgroundBalanceRefresh() {
  if (!cfg.USAGE_AUTO_REFRESH_MS) return;
  try {
    await balance.refreshAllBalances({ force: false });
  } catch (e) {
    logger.warn('background balance refresh failed', { message: e.message });
  }
}

function banner() {
  const s = pool.summary();
  const addr = cfg.HOST === '0.0.0.0' ? 'localhost' : cfg.HOST;
  log('────────────────────────────────────────────');
  log(`Capy2API 已启动 (v${cfg.VERSION})`);
  log(`  监听        http://${cfg.HOST}:${cfg.PORT}`);
  log(`  管理后台    http://${addr}:${cfg.PORT}/admin`);
  log(`  Base URL    http://${addr}:${cfg.PORT}/v1`);
  log(`  账号池      ${s.total} 个(可用 ${s.active} / 冷却 ${s.cooldown} / 失效 ${s.expired} / 停用 ${s.disabled})`);
  log(`  策略        ${s.strategy} · 代理池 ${proxyPool.summary().total} 个 · API Key ${keys.list().length} 个`);
  log(`  数据目录    ${cfg.DATA_DIR}`);
  if (!aauth.passwordConfigured()) {
    log('  ⚠ 未设置后台密码：管理后台已锁定。请设置 CAPY2API_ADMIN_PASSWORD 后重启');
  }
  if (keys.authDisabled()) {
    log('  ⚠ 尚未创建任何 API Key：/v1 端点当前不鉴权，仅适合本机使用');
  }
  log('────────────────────────────────────────────');
}

store.load();
server.listen(cfg.PORT, cfg.HOST, () => banner());
startThreadJanitor();
startAccountKeepalive();
const balanceTimer = setInterval(backgroundBalanceRefresh, cfg.USAGE_AUTO_REFRESH_MS || 5 * 60 * 1000);
balanceTimer.unref?.();
setTimeout(backgroundBalanceRefresh, 30_000).unref?.();

function shutdown(signal) {
  log(`收到 ${signal}，正在退出…`);
  stopThreadJanitor();
  stopAccountKeepalive();
  clearInterval(balanceTimer);
  closeAllRuntimes();
  store.flush();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref?.();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (e) => {
  log('unhandledRejection:', e && (e.stack || e.message || e));
});
