/**
 * 配额管理 — 替代 Cloudflare Durable Objects
 * 使用内存 + SQLite 持久化
 */

const db = require("./db");

const QUOTA_KEY = "quota:state";

function load() {
  const raw = db.kvGet(QUOTA_KEY);
  if (!raw) return { usedBytes: 0, reservedBytes: 0, reserved: {} };
  try {
    const state = JSON.parse(raw);
    if (!Number.isFinite(state.usedBytes)) state.usedBytes = 0;
    if (!Number.isFinite(state.reservedBytes)) state.reservedBytes = 0;
    if (!state.reserved || typeof state.reserved !== "object") state.reserved = {};
    return state;
  } catch (_) {
    return { usedBytes: 0, reservedBytes: 0, reserved: {} };
  }
}

function save(state) {
  db.kvPut(QUOTA_KEY, JSON.stringify(state));
}

function status() {
  const q = load();
  const maxTotalBytes = Number(process.env.MAX_TOTAL_BYTES) || 5368709120;
  return {
    usedBytes: q.usedBytes,
    reservedBytes: q.reservedBytes,
    totalBytes: q.usedBytes + q.reservedBytes,
    maxTotalBytes,
    percent: Math.round(((q.usedBytes + q.reservedBytes) / maxTotalBytes) * 10000) / 100,
  };
}

function reserve(token, size, maxTotalBytes) {
  const q = load();
  if (q.reserved[token]) return { ok: true };

  const projected = q.usedBytes + q.reservedBytes + size;
  if (projected > maxTotalBytes) {
    return { ok: false, error: "Limit reached", status: 409 };
  }

  q.reserved[token] = size;
  q.reservedBytes += size;
  save(q);
  return { ok: true };
}

function commit(token) {
  const q = load();
  const size = q.reserved[token];
  if (!size) return { ok: true };

  q.usedBytes += size;
  q.reservedBytes = Math.max(q.reservedBytes - size, 0);
  delete q.reserved[token];
  save(q);
  return { ok: true };
}

function release(token) {
  const q = load();
  const size = q.reserved[token];
  if (!size) return { ok: true };

  q.reservedBytes = Math.max(q.reservedBytes - size, 0);
  delete q.reserved[token];
  save(q);
  return { ok: true };
}

function adjust(delta) {
  const q = load();
  q.usedBytes = Math.max(q.usedBytes + delta, 0);
  save(q);
  return { ok: true };
}

function syncUsed(usedBytes) {
  const q = load();
  q.usedBytes = Number.isFinite(usedBytes) && usedBytes > 0 ? usedBytes : 0;
  save(q);
  return { ok: true };
}

function syncReserved(reserved) {
  const q = load();
  let reservedBytes = 0;
  const nextReserved = {};
  for (const [t, sizeValue] of Object.entries(reserved)) {
    const sz = Number(sizeValue);
    if (Number.isFinite(sz) && sz > 0) {
      nextReserved[t] = sz;
      reservedBytes += sz;
    }
  }
  q.reserved = nextReserved;
  q.reservedBytes = reservedBytes;
  save(q);
  return { ok: true };
}

module.exports = { status, reserve, commit, release, adjust, syncUsed, syncReserved };
