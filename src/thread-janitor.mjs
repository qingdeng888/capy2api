import fs from 'node:fs';
import path from 'node:path';
import { cfg } from './config.mjs';
import { log } from './util.mjs';
import * as pool from './account-pool.mjs';
import { conversations, getRuntime, toolBridge } from './capy-runtime.mjs';
import { isAuthError } from './capy/domain/errors.mjs';

// 上游线程（jam）删除接口一次可以带多个 id；这里分批，降低单次请求体与失败影响面。
const DELETE_BATCH_SIZE = 20;
const LIST_PAGE_LIMIT = 200;
const LIST_MAX_PAGES = 100;
const JAM_ID_PATTERN = /^jam_[A-Za-z0-9_-]+$/u;

export function isJamId(value) {
  return typeof value === 'string' && JAM_ID_PATTERN.test(value.trim());
}

function cleanJamIds(values) {
  const out = [];
  const seen = new Set();
  for (const value of Array.isArray(values) ? values : []) {
    const id = String(value ?? '').trim();
    if (!isJamId(id) || seen.has(id))
      continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size)
    out.push(list.slice(i, i + size));
  return out;
}

export function accountKeyFor(acc) {
  const uid = acc?.uid || acc?.name || '';
  return `${uid}@${acc?.orgId || ''}`;
}

function findAccountByKey(accountKey) {
  if (!accountKey)
    return null;
  const wanted = String(accountKey);
  return pool.getRawAccounts().find((acc) => accountKeyFor(acc) === wanted) || null;
}

async function contextOfAccount(acc, signal) {
  const rt = getRuntime(acc);
  const session = await rt.getSession(signal);
  const jwt = await rt.chat.sessionJwt(session, signal);
  return { rt, session, jwt };
}

async function listAllJams(rt, session, jwt, signal) {
  const items = [];
  const seenCursors = new Set();
  let cursor = '';
  for (let page = 0; page < LIST_MAX_PAGES; page += 1) {
    const result = await rt.app.listJams(jwt, session.orgId, {
      limit: LIST_PAGE_LIMIT,
      cursor,
      signal,
      clientId: session.clientId,
    });
    items.push(...result.items);
    if (!result.cursor || result.cursor === cursor || seenCursors.has(result.cursor))
      break;
    seenCursors.add(cursor);
    cursor = result.cursor;
  }
  return items;
}

export function activityTimeOfJam(item) {
  const fields = ['sortActivityAt', 'lastActivityAt', 'updatedAt', 'createdAt'];
  for (const field of fields) {
    const raw = item?.[field];
    if (!raw)
      continue;
    const time = Date.parse(raw);
    if (Number.isFinite(time))
      return time;
  }
  return 0;
}

/**
 * 从上游 GET /jams 返回的列表中挑出超时未活动的线程。
 * - skipIds：本地仍绑定着（无论是否忙）的线程交给绑定 GC 处理，避免重复删除
 * - ownedUid：仅自动清理当前账号用户自己创建的线程；手动“清除所有”不传该过滤
 */
export function expiredJamIds(items, { now = Date.now(), ttlMs = cfg.THREAD_TTL_MS, ownedUid = '', skipIds = null } = {}) {
  const cutoff = now - Math.max(0, Number(ttlMs) || 0);
  const out = [];
  for (const item of Array.isArray(items) ? items : []) {
    const id = String(item?.id ?? '').trim();
    if (!isJamId(id))
      continue;
    if (skipIds && skipIds.has(id))
      continue;
    if (ownedUid && item.userId && item.userId !== ownedUid)
      continue;
    const activity = activityTimeOfJam(item);
    if (!activity || activity > cutoff)
      continue;
    out.push(id);
  }
  return out;
}

/**
 * 调上游删除线程；批量失败时逐条重试。鉴权错误不再逐条重试。
 * deleted 中包含 outcome=not_found 的线程（上游已不存在，视为已清理）。
 */
export async function deleteJamsForAccount(acc, jamIds, signal) {
  const ids = cleanJamIds(jamIds);
  const result = { ok: 0, notFound: 0, deleted: [], failed: [], outcomes: [] };
  if (!ids.length)
    return result;
  const { rt, session, jwt } = await contextOfAccount(acc, signal);
  const outcomes = [];
  for (const batch of chunks(ids, DELETE_BATCH_SIZE)) {
    try {
      const res = await rt.app.deleteJams(jwt, session.orgId, batch, signal, session.clientId);
      outcomes.push(...(Array.isArray(res) ? res : []));
    } catch (error) {
      if (isAuthError(error)) {
        for (const id of batch)
          outcomes.push({ jamId: id, outcome: 'error', error: error.message });
        continue;
      }
      for (const id of batch) {
        try {
          const one = await rt.app.deleteJams(jwt, session.orgId, [id], signal, session.clientId);
          outcomes.push(...(Array.isArray(one) ? one : []));
        } catch (err) {
          outcomes.push({ jamId: id, outcome: 'error', error: err.message });
        }
      }
    }
  }
  const seen = new Set();
  for (const outcome of outcomes) {
    const id = String(outcome?.jamId ?? '').trim();
    if (!isJamId(id))
      continue;
    seen.add(id);
    const kind = String(outcome?.outcome ?? '') || 'error';
    const failure = kind === 'ok' || kind === 'not_found'
      ? null
      : { jamId: id, outcome: kind, error: String(outcome?.error ?? '') };
    result.outcomes.push({
      jamId: id,
      outcome: kind,
      ...(failure && failure.error ? { error: failure.error } : {}),
    });
    if (kind === 'ok') {
      result.ok += 1;
      result.deleted.push(id);
    } else if (kind === 'not_found') {
      result.notFound += 1;
      result.deleted.push(id);
    } else {
      result.failed.push(failure);
    }
  }
  for (const id of ids) {
    if (seen.has(id))
      continue;
    result.failed.push({ jamId: id, outcome: 'error', error: '上游未返回删除结果' });
  }
  return result;
}

function removeWorktrees(jamIds) {
  const base = path.resolve(cfg.WORKTREE_DIR);
  let removed = 0;
  for (const id of jamIds) {
    if (!isJamId(id))
      continue;
    const target = path.resolve(base, id);
    // 只清理 <WORKTREE_DIR>/<jamId> 这一层，避免任何路径穿越。
    if (path.dirname(target) !== base)
      continue;
    if (!fs.existsSync(target))
      continue;
    try {
      fs.rmSync(target, { recursive: true, force: true });
      removed += 1;
    } catch (error) {
      log(`清理线程工作区失败 ${id}:`, error.message);
    }
  }
  return removed;
}

/**
 * 删除这些 jam 对应的本地绑定、响应映射和本地工作区目录。
 * includeBusy=false 用于自动清理：正在处理的绑定跳过。
 */
function purgeLocalJams(jamIds, { includeBusy = false } = {}) {
  const ids = new Set(cleanJamIds(jamIds));
  const droppedKeys = [];
  const cancelJams = new Set();
  if (ids.size > 0) {
    for (const [key, entry] of [...conversations.entries]) {
      if (!entry?.jamId || !ids.has(entry.jamId))
        continue;
      if (entry.busy && !includeBusy)
        continue;
      droppedKeys.push(key);
      cancelJams.add(entry.jamId);
    }
  }
  for (const jamId of cancelJams) {
    try {
      toolBridge.cancel(jamId, '上游线程已删除');
    } catch {}
  }
  for (const key of droppedKeys)
    conversations.drop(key);
  const dirtyAccounts = new Set();
  for (const [responseId, record] of [...conversations.responses]) {
    const entry = record?.entry;
    if (!entry)
      continue;
    if (entry.dropped || ids.has(entry.jamId)) {
      conversations.responses.delete(responseId);
      if (entry.accountKey)
        dirtyAccounts.add(entry.accountKey);
    }
  }
  if (dirtyAccounts.size > 0)
    conversations.persistAccounts(dirtyAccounts);
  const worktrees = removeWorktrees([...ids]);
  return { bindings: droppedKeys.length, worktrees };
}

/**
 * 手动清除单个账号的全部上游线程（以及本地绑定 / 工作区）。
 */
export async function clearAccountThreads(accountId) {
  const acc = pool.getRawAccounts().find((item) => item.id === accountId);
  if (!acc) {
    const error = new Error('账号不存在');
    error.status = 404;
    throw error;
  }
  const key = accountKeyFor(acc);
  const { rt, session, jwt } = await contextOfAccount(acc);
  const items = await listAllJams(rt, session, jwt);
  const ids = new Set();
  for (const item of items) {
    const id = String(item?.id ?? '').trim();
    if (isJamId(id))
      ids.add(id);
  }
  for (const entry of conversations.entries.values()) {
    if (entry.accountKey === key && isJamId(entry.jamId))
      ids.add(entry.jamId);
  }
  const list = [...ids];
  const result = await deleteJamsForAccount(acc, list);
  const local = purgeLocalJams(result.deleted, { includeBusy: true });
  return {
    accountId: acc.id,
    name: acc.name,
    total: list.length,
    ok: result.ok,
    notFound: result.notFound,
    deleted: result.deleted.length,
    failed: result.failed,
    outcomes: result.outcomes,
    bindingsDropped: local.bindings,
    worktreesRemoved: local.worktrees,
  };
}

/**
 * 手动清除指定账号（不传 ids 则全部账号）的全部上游线程。
 */
export async function clearAllThreads({ ids } = {}) {
  const wanted = Array.isArray(ids) && ids.length > 0 ? new Set(ids.map(String)) : null;
  const accounts = pool.getRawAccounts().filter((acc) => !wanted || wanted.has(acc.id));
  const results = [];
  const errors = [];
  let total = 0;
  let deleted = 0;
  let failed = 0;
  let bindingsDropped = 0;
  let worktreesRemoved = 0;
  for (const acc of accounts) {
    try {
      const one = await clearAccountThreads(acc.id);
      results.push(one);
      total += one.total;
      deleted += one.deleted;
      failed += one.failed.length;
      bindingsDropped += one.bindingsDropped;
      worktreesRemoved += one.worktreesRemoved;
    } catch (error) {
      errors.push({ accountId: acc.id, name: acc.name, error: error.message });
    }
  }
  return {
    accounts: results,
    errors,
    total,
    deleted,
    failed,
    bindingsDropped,
    worktreesRemoved,
  };
}

/**
 * 绑定 GC：本地绑定超过 TTL 未再使用 ⇒ 删除对应上游线程、本地绑定和工作区。
 * 上游删除失败的绑定保留在注册表里，下一轮重试。
 */
export async function gcExpiredBindings(now = Date.now()) {
  const ttl = cfg.THREAD_TTL_MS;
  const cutoff = now - ttl;
  const byAccount = new Map();
  for (const entry of conversations.entries.values()) {
    if (!entry || entry.busy || entry.dropped || !isJamId(entry.jamId))
      continue;
    if (entry.lastUsed > cutoff)
      continue;
    const key = entry.accountKey || '';
    if (!byAccount.has(key))
      byAccount.set(key, new Set());
    byAccount.get(key).add(entry.jamId);
  }
  const summary = {
    accounts: 0, deleted: 0, failed: 0, bindings: 0, worktrees: 0,
  };
  for (const [key, set] of byAccount) {
    const ids = [...set];
    const acc = findAccountByKey(key);
    summary.accounts += 1;
    let result;
    if (!acc) {
      // 账号已从池中移除：上游线程无法再删除，只能清理本地数据。
      result = { ok: 0, notFound: 0, deleted: ids, failed: [], outcomes: [] };
    } else {
      try {
        result = await deleteJamsForAccount(acc, ids);
      } catch (error) {
        log(`线程自动清理：账号 ${acc.name || acc.id} 删除上游线程失败：${error.message}`);
        result = { ok: 0, notFound: 0, deleted: [], failed: ids.map((jamId) => ({ jamId, outcome: 'error', error: error.message })), outcomes: [] };
      }
    }
    summary.deleted += result.deleted.length;
    summary.failed += result.failed.length;
    if (result.deleted.length > 0) {
      const local = purgeLocalJams(result.deleted, { includeBusy: false });
      summary.bindings += local.bindings;
      summary.worktrees += local.worktrees;
    }
    if (!acc) {
      const local = purgeLocalJams(ids, { includeBusy: false });
      summary.bindings += local.bindings;
      summary.worktrees += local.worktrees;
    }
  }
  return summary;
}

/**
 * 兜底扫描：账号上游里超过 TTL 未活动、且本地没有有效绑定的线程（例如重启前遗留、
 * 或本地绑定已被 sweep 掉）也一并删除。
 */
export async function gcOrphanUpstreamJams(now = Date.now()) {
  const ttl = cfg.THREAD_TTL_MS;
  const summary = {
    accounts: 0, scanned: 0, deleted: 0, ok: 0, notFound: 0, failed: 0, bindings: 0, worktrees: 0, errors: 0,
  };
  const bound = new Set();
  for (const entry of conversations.entries.values()) {
    if (!entry.dropped && isJamId(entry.jamId))
      bound.add(entry.jamId);
  }
  for (const acc of pool.getRawAccounts()) {
    if (acc.enabled === false)
      continue;
    summary.accounts += 1;
    let ctx;
    try {
      ctx = await contextOfAccount(acc);
    } catch (error) {
      summary.errors += 1;
      log(`线程扫描：账号 ${acc.name || acc.id} 登录态不可用：${error.message}`);
      continue;
    }
    let items;
    try {
      items = await listAllJams(ctx.rt, ctx.session, ctx.jwt);
    } catch (error) {
      summary.errors += 1;
      log(`线程扫描：账号 ${acc.name || acc.id} 获取上游线程列表失败：${error.message}`);
      continue;
    }
    summary.scanned += items.length;
    const expired = expiredJamIds(items, {
      now,
      ttlMs: ttl,
      ownedUid: ctx.session.uid || '',
      skipIds: bound,
    });
    if (!expired.length)
      continue;
    let result;
    try {
      result = await deleteJamsForAccount(acc, expired);
    } catch (error) {
      summary.errors += 1;
      summary.failed += expired.length;
      log(`线程扫描：账号 ${acc.name || acc.id} 删除上游线程失败：${error.message}`);
      continue;
    }
    summary.ok += result.ok;
    summary.notFound += result.notFound;
    summary.deleted += result.deleted.length;
    summary.failed += result.failed.length;
    if (result.deleted.length > 0) {
      const local = purgeLocalJams(result.deleted, { includeBusy: false });
      summary.bindings += local.bindings;
      summary.worktrees += local.worktrees;
    }
  }
  return summary;
}

let bindingsTimer = null;
let scanTimer = null;
const bootTimers = [];
let bindingsRunning = false;
let scanRunning = false;

async function runBindings() {
  if (bindingsRunning)
    return;
  bindingsRunning = true;
  try {
    const summary = await gcExpiredBindings();
    if (summary.deleted || summary.failed)
      log(`线程自动清理：删除上游线程 ${summary.deleted} 个，失败 ${summary.failed} 个，清理绑定 ${summary.bindings} 个，清理工作区 ${summary.worktrees} 个`);
  } catch (error) {
    log('线程自动清理异常:', error && (error.stack || error.message || error));
  } finally {
    bindingsRunning = false;
  }
}

async function runScan() {
  if (scanRunning)
    return;
  scanRunning = true;
  try {
    const summary = await gcOrphanUpstreamJams();
    if (summary.deleted || summary.failed || summary.errors)
      log(`线程扫描：扫描 ${summary.scanned} 个上游线程，清理超时线程 ${summary.deleted} 个，失败 ${summary.failed} 个，错误账号 ${summary.errors} 个`);
  } catch (error) {
    log('线程扫描异常:', error && (error.stack || error.message || error));
  } finally {
    scanRunning = false;
  }
}

export function startThreadJanitor() {
  if (cfg.THREAD_GC_INTERVAL_MS > 0 && !bindingsTimer) {
    bindingsTimer = setInterval(runBindings, cfg.THREAD_GC_INTERVAL_MS);
    bindingsTimer.unref?.();
    const boot = setTimeout(runBindings, Math.min(15_000, cfg.THREAD_GC_INTERVAL_MS));
    boot.unref?.();
    bootTimers.push(boot);
  }
  if (cfg.THREAD_GC_SCAN_INTERVAL_MS > 0 && !scanTimer) {
    scanTimer = setInterval(runScan, cfg.THREAD_GC_SCAN_INTERVAL_MS);
    scanTimer.unref?.();
    const boot = setTimeout(runScan, Math.min(30_000, cfg.THREAD_GC_SCAN_INTERVAL_MS));
    boot.unref?.();
    bootTimers.push(boot);
  }
}

export function stopThreadJanitor() {
  if (bindingsTimer) {
    clearInterval(bindingsTimer);
    bindingsTimer = null;
  }
  if (scanTimer) {
    clearInterval(scanTimer);
    scanTimer = null;
  }
  while (bootTimers.length > 0)
    clearTimeout(bootTimers.pop());
}
