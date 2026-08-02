/**
 * SQLite 数据库 — 替代 Cloudflare KV
 *
 * 表结构:
 *   kv       — 通用 key-value 存储 (meta, short, session, upload, rate limit, etc.)
 *   meta     — 文件元数据 (高性能查询)
 *   shorts   — 短链接映射
 *   sessions — 登录会话
 *   quota    — 配额记录
 */

const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

let _db = null;

function getDb() {
  if (_db) return _db;
  const dir = process.env.DATA_DIR || path.join(__dirname, "..", "data");
  fs.mkdirSync(dir, { recursive: true });
  _db = new Database(path.join(dir, "app.db"));
  _db.pragma("journal_mode = WAL");
  _db.pragma("busy_timeout = 5000");
  _db.exec(`
    CREATE TABLE IF NOT EXISTS kv (
      key    TEXT PRIMARY KEY,
      value  TEXT NOT NULL,
      expires_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_kv_expires ON kv(expires_at);

    CREATE TABLE IF NOT EXISTS files (
      key          TEXT PRIMARY KEY,
      original_name TEXT,
      size         INTEGER DEFAULT 0,
      uploaded_at  TEXT,
      expires_at   TEXT,
      group_id     TEXT,
      short_code   TEXT UNIQUE,
      content_type TEXT,
      extra        TEXT DEFAULT '{}'
    );
    CREATE INDEX IF NOT EXISTS idx_files_short ON files(short_code);
    CREATE INDEX IF NOT EXISTS idx_files_expires ON files(expires_at);
    CREATE INDEX IF NOT EXISTS idx_files_group ON files(group_id);

    CREATE TABLE IF NOT EXISTS collections (
      id          TEXT PRIMARY KEY,
      data        TEXT NOT NULL,
      expires_at  TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_col_expires ON collections(expires_at);
  `);
  return _db;
}

// ── KV 兼容层 ──────────────────────────────────────────────────────────

function kvKey(k) {
  return `kv:${k}`;
}

function kvGet(key) {
  const db = getDb();
  const row = db.prepare("SELECT value, expires_at FROM kv WHERE key = ?").get(kvKey(key));
  if (!row) return null;
  if (row.expires_at && row.expires_at < Date.now()) {
    db.prepare("DELETE FROM kv WHERE key = ?").run(kvKey(key));
    return null;
  }
  return row.value;
}

function kvPut(key, value, opts = {}) {
  const db = getDb();
  const expiresAt = opts.expirationTtl
    ? Date.now() + opts.expirationTtl * 1000
    : null;
  db.prepare(
    "INSERT OR REPLACE INTO kv (key, value, expires_at) VALUES (?, ?, ?)"
  ).run(kvKey(key), String(value), expiresAt);
}

function kvDelete(key) {
  const db = getDb();
  db.prepare("DELETE FROM kv WHERE key = ?").run(kvKey(key));
}

function kvList(opts = {}) {
  const db = getDb();
  const prefix = opts.prefix || "";
  const fullPrefix = kvKey(prefix);
  const rows = db.prepare(
    "SELECT key, value FROM kv WHERE key LIKE ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT 1000"
  ).all(fullPrefix + "%", Date.now());
  return rows.map(r => ({ name: r.key.replace("kv:", ""), value: r.value }));
}

// ── 文件元数据 ──────────────────────────────────────────────────────────

function fileMetaGet(key) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM files WHERE key = ?").get(key);
  if (!row) return null;
  const extra = JSON.parse(row.extra || "{}");
  return {
    key: row.key,
    originalName: row.original_name,
    size: row.size,
    uploadedAt: row.uploaded_at,
    expiresAt: row.expires_at,
    groupId: row.group_id,
    shortCode: row.short_code,
    contentType: row.content_type,
    extra,
    category: extra.category || null,
    permanent: extra.permanent || false,
  };
}

function fileMetaPut(key, meta) {
  const db = getDb();
  const extra = {
    ...(meta.extra || {}),
    ...((meta.category || meta.permanent !== undefined) ? { category: meta.category, permanent: meta.permanent } : {}),
    // 上传者身份(用于文件级密码的所有权校验)
    ...(meta.visitorToken ? { visitorToken: meta.visitorToken } : {}),
    ...(meta.creatorIp ? { creatorIp: meta.creatorIp } : {}),
  };
  db.prepare(`
    INSERT OR REPLACE INTO files (key, original_name, size, uploaded_at, expires_at, group_id, short_code, content_type, extra)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    key,
    meta.originalName || null,
    meta.size || 0,
    meta.uploadedAt || null,
    meta.expiresAt || null,
    meta.groupId || null,
    meta.shortCode || null,
    meta.contentType || null,
    JSON.stringify(extra)
  );
}

function fileMetaDelete(key) {
  const db = getDb();
  db.prepare("DELETE FROM files WHERE key = ?").run(key);
}

function fileMetaList(opts = {}) {
  const db = getDb();
  const limit = opts.limit || 100;
  const offset = opts.offset || 0;
  const rows = db.prepare(
    "SELECT * FROM files ORDER BY uploaded_at DESC LIMIT ? OFFSET ?"
  ).all(limit, offset);
  return rows.map(r => ({
    key: r.key,
    originalName: r.original_name,
    size: r.size,
    uploadedAt: r.uploaded_at,
    expiresAt: r.expires_at,
    groupId: r.group_id,
    shortCode: r.short_code,
    contentType: r.content_type,
    extra: JSON.parse(r.extra || "{}"),
  }));
}

function fileMetaByShort(code) {
  const db = getDb();
  const row = db.prepare("SELECT key FROM files WHERE short_code = ?").get(code);
  return row ? row.key : null;
}

// ── 集合 ────────────────────────────────────────────────────────────────

function collectionGet(id) {
  const db = getDb();
  const row = db.prepare("SELECT data FROM collections WHERE id = ?").get(id);
  if (!row) return null;
  try { return JSON.parse(row.data); } catch (_) { return null; }
}

function collectionPut(id, data) {
  const db = getDb();
  const expiresAt = data.expiresAt || null;
  db.prepare(
    "INSERT OR REPLACE INTO collections (id, data, expires_at) VALUES (?, ?, ?)"
  ).run(id, JSON.stringify(data), expiresAt);
}

function collectionDelete(id) {
  const db = getDb();
  db.prepare("DELETE FROM collections WHERE id = ?").run(id);
}

// ── 清理过期数据 ────────────────────────────────────────────────────────

function cleanupExpired() {
  const db = getDb();
  const now = new Date().toISOString();
  // 删除过期的 kv
  db.prepare("DELETE FROM kv WHERE expires_at IS NOT NULL AND expires_at < ?").run(Date.now());
  // 删除过期的文件元数据（不删文件本身，由应用层处理）
  // 只做 kv 清理，文件清理由 cleanup handler 负责
  console.log("KV cleanup done");
}

module.exports = {
  getDb,
  kvGet,
  kvPut,
  kvDelete,
  kvList,
  fileMetaGet,
  fileMetaPut,
  fileMetaDelete,
  fileMetaList,
  fileMetaByShort,
  collectionGet,
  collectionPut,
  collectionDelete,
  cleanupExpired,
};
