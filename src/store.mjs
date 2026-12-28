import fs from 'node:fs';
import { cfg } from './config.mjs';
import { log } from './util.mjs';
import { emptyStats, normalizeAccount } from './account.mjs';

let data = null;
let saveTimer = null;

function defaults() {
  return {
    version: 1,
    accounts: [],
    keys: [],
    settings: {
      strategy: cfg.DEFAULT_STRATEGY || 'round_robin',
      cooldownMinutes: cfg.DEFAULT_COOLDOWN_MINUTES || 60,
      adminPassword: null,
      logRequests: true,
      stickyEnabled: true,
      stickyTtlMinutes: 30,
    },
    usage: { daily: {}, hourly: {} },
    proxies: [],
    currentIdx: 0,
  };
}

function ensureDir() {
  fs.mkdirSync(cfg.DATA_DIR, { recursive: true, mode: 0o700 });
}

function load() {
  if (data) return data;
  let text = null;
  try {
    text = fs.readFileSync(cfg.STORE_FILE, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') {
      throw new Error(
        `store.json exists but cannot be read (${e.code || 'unknown'}): ${cfg.STORE_FILE}\n` +
        'Refusing to start so real credentials are not overwritten by an empty store.',
      );
    }
  }
  data = defaults();
  let raw = null;
  if (text !== null) {
    try {
      raw = JSON.parse(text);
    } catch {
      const bak = `${cfg.STORE_FILE}.corrupt-${Date.now()}`;
      try {
        fs.renameSync(cfg.STORE_FILE, bak);
        log('store.json is corrupt, original backed up to', bak);
      } catch {
        log('store.json is corrupt and backup failed; starting with empty data');
      }
    }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    data.accounts = Array.isArray(raw.accounts) ? raw.accounts.map(normalizeAccount) : [];
    data.keys = Array.isArray(raw.keys) ? raw.keys : [];
    data.settings = Object.assign(defaults().settings, raw.settings || {});
    data.usage = Object.assign(defaults().usage, raw.usage || {});
    if (!data.usage.daily || typeof data.usage.daily !== 'object') data.usage.daily = {};
    if (!data.usage.hourly || typeof data.usage.hourly !== 'object') data.usage.hourly = {};
    data.proxies = Array.isArray(raw.proxies) ? raw.proxies : [];
    data.currentIdx = Number(raw.currentIdx) || 0;
    log('loaded data:', cfg.STORE_FILE, `accounts=${data.accounts.length} keys=${data.keys.length}`);
  } else {
    save();
  }
  return data;
}

function save() {
  if (!data) return;
  ensureDir();
  const tmp = `${cfg.STORE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  try {
    fs.chmodSync(tmp, 0o600);
  } catch {}
  fs.renameSync(tmp, cfg.STORE_FILE);
  try {
    fs.chmodSync(cfg.STORE_FILE, 0o600);
  } catch {}
}

function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      save();
    } catch (e) {
      log('store save failed:', e.message);
    }
  }, 300);
  saveTimer.unref?.();
}

function flush() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    save();
  } catch {}
}

export const store = { load, save, saveSoon, flush, ensureDir, get: load, defaults };
export { emptyStats };
