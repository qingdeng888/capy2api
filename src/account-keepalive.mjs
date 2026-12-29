import { cfg } from './config.mjs';
import { log } from './util.mjs';
import * as pool from './account-pool.mjs';
import { getRuntime } from './capy-runtime.mjs';

const INITIAL_DELAY_MS = 20_000;
const REQUEST_TIMEOUT_MS = 20_000;

let timer = null;
let stopped = true;
let running = false;

// Force-refresh each account's Clerk session: this rotates and persists the
// __client cookie through the runtime wrapper and updates sessionOk/Error.
export async function keepaliveAccountsOnce({ signal } = {}) {
  const list = pool.getRawAccounts().filter((a) => a.status !== 'disabled' && a.clientJwt && a.sessionId);
  const out = { total: list.length, ok: 0, failed: [] };
  for (const acc of list) {
    if (signal?.aborted) break;
    try {
      const rt = getRuntime(acc);
      const passed = { clientJwt: acc.clientJwt, sessionId: acc.sessionId };
      await rt.app.sessionJwt(passed, signal || AbortSignal.timeout(REQUEST_TIMEOUT_MS));
      if (passed.clientJwt && passed.clientJwt !== acc.clientJwt)
        acc.clientJwt = passed.clientJwt;
      out.ok++;
    } catch (e) {
      out.failed.push(`${acc.name || acc.id}: ${e.message || e}`);
      log(`[${acc.name || acc.id}] session keepalive failed: ${e.message || e}`);
    }
  }
  if (list.length > 0)
    log(`账号会话保活: 成功 ${out.ok}/${out.total}${out.failed.length ? `，失败 ${out.failed.length}` : ''}`);
  return out;
}

function schedule(delay) {
  if (stopped || !(cfg.ACCOUNT_KEEPALIVE_MS > 0))
    return;
  timer = setTimeout(async () => {
    timer = null;
    if (stopped)
      return;
    running = true;
    try {
      await keepaliveAccountsOnce();
    } catch (e) {
      log('账号会话保活异常:', e && (e.stack || e.message || e));
    } finally {
      running = false;
      schedule(cfg.ACCOUNT_KEEPALIVE_MS);
    }
  }, delay);
  timer.unref?.();
}

export function startAccountKeepalive() {
  if (timer || running || !(cfg.ACCOUNT_KEEPALIVE_MS > 0))
    return;
  stopped = false;
  schedule(Math.min(INITIAL_DELAY_MS, cfg.ACCOUNT_KEEPALIVE_MS));
}

export function stopAccountKeepalive() {
  stopped = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
