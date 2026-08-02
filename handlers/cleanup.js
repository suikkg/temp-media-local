/**
 * 定时清理过期文件
 */

const { usageRequest } = require("../lib/utils");
const { deleteObjectAndMeta, batchGetMetadata } = require("../lib/meta");
const store = require("../lib/store");
const db = require("../lib/db");
const quota = require("../lib/quota");
const path = require("path");
const fs = require("fs");

async function handleCleanup() {
  const now = Date.now();
  const allKeys = [];

  const listing = store.list({ limit: 10000 });
  for (const obj of listing.objects) {
    allKeys.push(obj.key);
  }

  const { metaMap, headMap } = await batchGetMetadata(allKeys);
  let total = 0;

  for (const key of allKeys) {
    const meta = metaMap.get(key);
    const head = headMap.get(key);
    if (!head && !meta) continue;
    const expiresAt = meta?.expiresAt || head?.customMetadata?.expiresAt || null;
    const fileSize = head ? head.size || 0 : (meta?.size || 0);

    // Always count file size for quota sync (even permanent files)
    total += fileSize;

    // Permanent files: don't delete, just counted above
    if (!expiresAt) continue;

    // Expired: delete
    if (Date.parse(expiresAt) <= now) {
      await deleteObjectAndMeta(key, head || { size: meta?.size }, meta);
      continue;
    }
  }

  await usageRequest("/sync-used", { usedBytes: total });

  // 同步 reserved
  const reserved = {};
  const kvList = db.kvList({ prefix: "upload:" });
  for (const item of kvList) {
    const record = JSON.parse(item.value);
    const token = item.name.replace("upload:", "");
    const size = Number(record.size);
    if (Number.isFinite(size) && size > 0) {
      reserved[token] = size;
    }
  }
  await usageRequest("/sync-reserved", { reserved });

  // Clean up orphaned .parts directories (uploads started but never completed)
  await cleanupOrphanedParts();

  console.log("Cleanup complete");
}

async function cleanupOrphanedParts() {
  const storeDir = process.env.STORE_DIR || path.join(__dirname, "..", "data", "files");
  const partsDir = path.join(storeDir, ".parts");
  if (!fs.existsSync(partsDir)) return;

  const entries = fs.readdirSync(partsDir, { withFileTypes: true });
  let removed = 0;
  let freedBytes = 0;

  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const token = ent.name;
    const tokenDir = path.join(partsDir, token);

    // Check if upload token still exists
    const raw = db.kvGet(`upload:${token}`);
    if (raw) continue; // Still active — skip

    // Orphaned — remove the entire directory
    try {
      // Calculate size before removal
      const size = getDirSize(tokenDir);
      fs.rmSync(tokenDir, { recursive: true, force: true });
      freedBytes += size;
      removed++;
      console.log(`Cleaned orphaned .parts: ${token} (${(size / 1024 / 1024).toFixed(1)}MB)`);
    } catch (e) {
      console.error(`Failed to clean .parts/${token}:`, e.message);
    }
  }

  if (removed > 0) {
    console.log(`Orphaned .parts cleanup: removed ${removed} dirs, freed ${(freedBytes / 1024 / 1024).toFixed(1)}MB`);
  }
}

function getDirSize(dirPath) {
  let size = 0;
  try {
    const files = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const f of files) {
      const fp = path.join(dirPath, f.name);
      if (f.isDirectory()) {
        size += getDirSize(fp);
      } else {
        size += fs.statSync(fp).size;
      }
    }
  } catch (_) {}
  return size;
}

module.exports = { handleCleanup };
