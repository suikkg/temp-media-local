/**
 * 定时清理过期文件
 */

const { usageRequest } = require("../lib/utils");
const { deleteObjectAndMeta, batchGetMetadata } = require("../lib/meta");
const store = require("../lib/store");
const db = require("../lib/db");
const quota = require("../lib/quota");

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
    if (expiresAt && Date.parse(expiresAt) <= now) {
      await deleteObjectAndMeta(key, head || { size: meta?.size }, meta);
      continue;
    }
    total += head ? head.size || 0 : (meta?.size || 0);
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

  console.log("Cleanup complete");
}

module.exports = { handleCleanup };
