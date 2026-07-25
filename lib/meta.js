/**
 * 元数据管理 — SQLite 替代 KV
 */

const db = require("./db");
const { randomShortCode, logError } = require("./utils");

// ── 兼容旧接口 ──────────────────────────────────────────────────────────

async function readMeta(key) {
  return db.fileMetaGet(key);
}

async function saveMeta(key, meta) {
  db.fileMetaPut(key, meta);
}

async function deleteMeta(key) {
  db.fileMetaDelete(key);
}

function buildMetaFromHead(key, head) {
  if (!head) return null;
  const custom = head.customMetadata || {};
  return {
    key,
    originalName: custom.originalName || key.split("/").pop(),
    size: head.size,
    uploadedAt: custom.uploadedAt || (head.uploaded ? head.uploaded.toISOString() : null),
    expiresAt: custom.expiresAt || null,
    groupId: custom.groupId || null,
    shortCode: custom.shortCode || null,
  };
}

async function getMetaForKey(key, head) {
  const meta = await readMeta(key);
  if (meta) return meta;
  if (head) return buildMetaFromHead(key, head);
  const fresh = require("./store").head(key);
  if (!fresh) return null;
  return buildMetaFromHead(key, fresh);
}

function extractExpiresAt(meta, head) {
  return meta?.expiresAt || head?.customMetadata?.expiresAt || null;
}

async function ensureShortCode(key, meta) {
  if (meta?.shortCode) return meta.shortCode;
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = randomShortCode();
    const existing = db.fileMetaByShort(code);
    if (existing) continue;
    const nextMeta = { ...(meta || {}), shortCode: code };
    await saveMeta(key, nextMeta);
    return code;
  }
  return null;
}

async function resolveShortCode(code) {
  return db.fileMetaByShort(code);
}

async function deleteShortCode(meta) {
  // short_code is stored in files table; handled by deleteMeta
}

async function deleteObjectAndMeta(key, head, meta) {
  require("./store").del(key);
  if (head?.size) {
    const quota = require("./quota");
    quota.adjust(-head.size);
  }
  if (meta?.shortCode) {
    // short code cleanup is automatic via files table
  }
  await deleteMeta(key);
}

// 批量获取元数据
async function batchGetMetadata(keys, options = {}) {
  const store = require("./store");
  const metaMap = new Map();
  const headMap = new Map();

  for (const key of keys) {
    const meta = await readMeta(key);
    if (meta) {
      metaMap.set(key, meta);
    } else {
      const h = store.head(key);
      if (h) headMap.set(key, h);
    }
  }

  return { metaMap, headMap };
}

module.exports = {
  readMeta,
  saveMeta,
  deleteMeta,
  buildMetaFromHead,
  getMetaForKey,
  extractExpiresAt,
  ensureShortCode,
  resolveShortCode,
  deleteShortCode,
  deleteObjectAndMeta,
  batchGetMetadata,
};
