import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(SRC_DIR, '..');

function intEnv(name, fallback, min = 0) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

function boolEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on', 'enabled'].includes(String(raw).trim().toLowerCase());
}

function csvEnv(name) {
  return String(process.env[name] || '')
    .split(/[,，\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const dataDir = path.resolve(process.env.CAPY2API_DATA_DIR || process.env.PROXY_DATA_DIR || path.join(ROOT_DIR, 'data'));
const threadsDir = path.join(dataDir, 'threads');
const worktreeDir = path.resolve(process.env.CAPY2API_WORKTREE_DIR || path.join(dataDir, 'worktrees'));

export const cfg = {
  VERSION: '0.1.0',
  ROOT_DIR,
  DATA_DIR: dataDir,
  STORE_FILE: path.join(dataDir, 'store.json'),
  LOG_DIR: path.join(dataDir, 'logs'),
  THREADS_DIR: threadsDir,
  WORKTREE_DIR: worktreeDir,

  HOST: process.env.CAPY2API_HOST || process.env.HOST || '0.0.0.0',
  PORT: intEnv('CAPY2API_PORT', intEnv('PORT', 8791, 1), 1),
  QUIET: boolEnv('CAPY2API_QUIET', false),

  ENV_ADMIN_PASSWORD: process.env.CAPY2API_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || '',
  ENV_API_KEYS: csvEnv('CAPY2API_API_KEYS').concat(csvEnv('PROXY_API_KEYS')),
  SESSION_TTL_MS: 12 * 60 * 60 * 1000,

  DEFAULT_STRATEGY: process.env.CAPY2API_STRATEGY || 'round_robin',
  DEFAULT_COOLDOWN_MINUTES: intEnv('CAPY2API_COOLDOWN_MINUTES', 60, 1),
  MAX_ACCOUNT_RETRY: intEnv('CAPY2API_MAX_ACCOUNT_RETRY', 3, 1),
  MAX_CONCURRENT_PER_ACCOUNT: intEnv('CAPY2API_MAX_CONCURRENT_PER_ACCOUNT', 2, 1),
  MAX_BODY_BYTES: intEnv('CAPY2API_MAX_BODY_MB', 32, 1) * 1024 * 1024,
  FIRST_EVENT_TIMEOUT_MS: intEnv('CAPY2API_FIRST_EVENT_TIMEOUT_MS', 120_000, 1000),

  // Matches upstream magpie-capy-desktop default: file tools + bash. Set to
  // `files` or `off` to restrict what remote Capy threads may run on the host.
  MACHINE_TOOLS: process.env.CAPY2API_MACHINE_TOOLS || 'full',
  // OpenAI-compatible clients normally declare their own tools; keep Capy's
  // native tools disabled so a turn only uses the tools the client sent.
  // Set CAPY2API_NATIVE_TOOLS=1 to let Capy run its own tools when the request
  // has no `tools`.
  NATIVE_TOOLS: boolEnv('CAPY2API_NATIVE_TOOLS', false),
  REALTIME_ENABLED: boolEnv('CAPY2API_REALTIME', true),
  THREAD_REUSE: boolEnv('CAPY2API_THREAD_REUSE', true),
  THREAD_PERSIST: boolEnv('CAPY2API_THREAD_PERSIST', true),
  THREAD_TTL_MS: intEnv('CAPY2API_THREAD_TTL_MS', 2 * 60 * 60 * 1000, 1000),
  THREAD_GC_INTERVAL_MS: intEnv('CAPY2API_THREAD_GC_INTERVAL_MS', 60 * 1000, 0),
  THREAD_GC_SCAN_INTERVAL_MS: intEnv('CAPY2API_THREAD_GC_SCAN_INTERVAL_MS', 5 * 60 * 1000, 0),
  THREAD_MAX: intEnv('CAPY2API_THREAD_MAX', 256, 1),
  PROMPT_VARIANT: String(process.env.CAPY2API_PROMPT_VARIANT || 'auto').trim().toLowerCase(),
  PREWARM_DEVICE: boolEnv('CAPY2API_PREWARM_DEVICE', true),
  DEVICE_NAME: process.env.CAPY2API_DEVICE_NAME || '',
  PROJECT_ID: process.env.CAPY2API_PROJECT_ID || '',
  DEVICE_ID: process.env.CAPY2API_DEVICE_ID || '',
  WORKSPACE: process.env.CAPY2API_WORKSPACE || '',
  API_KEY_NAME: process.env.CAPY2API_API_KEY_NAME || 'capy2api',
  USAGE_AUTO_REFRESH_MS: intEnv('CAPY2API_USAGE_AUTO_REFRESH_MS', 5 * 60 * 1000, 0),
  // Proactively refresh each account's Clerk session and persist rotated
  // credentials. 0 disables the background keepalive.
  ACCOUNT_KEEPALIVE_MS: intEnv('CAPY2API_ACCOUNT_KEEPALIVE_MS', 5 * 60 * 1000, 0),
  USAGE_RETENTION_DAYS: intEnv('CAPY2API_USAGE_RETENTION_DAYS', 180, 1),
  REQLOG_RETENTION_DAYS: intEnv('CAPY2API_REQLOG_RETENTION_DAYS', 30, 1),
  LOG_RING_SIZE: intEnv('CAPY2API_LOG_RING_SIZE', 500, 10),
  STICKY_MAX_ENTRIES: intEnv('CAPY2API_STICKY_MAX_ENTRIES', 5000, 10),
  CONVERSATION_TTL_MS: intEnv('CAPY2API_CONVERSATION_TTL_MS', 30 * 60 * 1000, 1000),
};

export default cfg;
