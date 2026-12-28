import fs from 'node:fs';
import path from 'node:path';
import { cfg } from './config.mjs';
import { log, pad2 } from './util.mjs';

const DIR = cfg.LOG_DIR;
const PREFIX = 'requests-';
let lastPrune = 0;

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function fileFor(day) {
  return path.join(DIR, `${PREFIX}${day}.jsonl`);
}

function ensureDir() {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
}

function prune() {
  const now = Date.now();
  if (now - lastPrune < 60 * 60 * 1000) return;
  lastPrune = now;
  const cutoff = now - cfg.REQLOG_RETENTION_DAYS * 86400000;
  let names;
  try {
    names = fs.readdirSync(DIR);
  } catch {
    return;
  }
  for (const name of names) {
    const m = /^requests-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
    if (!m) continue;
    const t = Date.parse(m[1] + 'T00:00:00');
    if (!Number.isNaN(t) && t < cutoff) {
      try {
        fs.unlinkSync(path.join(DIR, name));
      } catch {}
    }
  }
}

export function append(entry) {
  if (!entry || typeof entry !== 'object') return;
  const ts = Number(entry.ts) || Date.now();
  const day = dayKey(new Date(ts));
  try {
    ensureDir();
    prune();
    fs.appendFileSync(fileFor(day), JSON.stringify(Object.assign({}, entry, { ts })) + '\n', { mode: 0o600 });
  } catch (e) {
    log('[reqlog] append failed:', e.message);
  }
}

export function readDay(day) {
  const file = fileFor(day);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {}
  }
  return out;
}

export function readRange(fromDay, toDay) {
  const out = [];
  for (const day of listDays()) {
    if (day < fromDay || day > toDay) continue;
    out.push(...readDay(day));
  }
  out.sort((a, b) => (a.ts || 0) - (b.ts || 0));
  return out;
}

export function listDays() {
  let names;
  try {
    names = fs.readdirSync(DIR);
  } catch {
    return [];
  }
  return names
    .map((n) => (/^requests-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(n) || [])[1])
    .filter(Boolean)
    .sort();
}

export function files() {
  return listDays().map((day) => {
    let size = 0;
    let mtime = 0;
    try {
      const st = fs.statSync(fileFor(day));
      size = st.size;
      mtime = st.mtimeMs;
    } catch {}
    return { day, size, mtime, file: fileFor(day) };
  });
}

export function flush() {}

export const reqlog = { append, readDay, readRange, listDays, files, dayKey, flush, DIR };
