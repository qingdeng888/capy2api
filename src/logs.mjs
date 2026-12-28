import { cfg } from './config.mjs';

const ring = [];
let seq = 0;

export function push(entry) {
  ring.push(Object.assign({ id: ++seq, ts: Date.now() }, entry));
  if (ring.length > cfg.LOG_RING_SIZE) ring.splice(0, ring.length - cfg.LOG_RING_SIZE);
}

export function list(limit = 200) {
  const n = Math.max(1, Math.min(Number(limit) || 200, cfg.LOG_RING_SIZE));
  return ring.slice(-n).reverse();
}

export function clear() {
  ring.length = 0;
}

export function lastId() {
  return seq;
}

export const logs = { push, list, clear, lastId };
