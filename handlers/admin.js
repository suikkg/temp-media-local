/**
 * 管理接口 handler
 */

const { jsonResponse, errorResponse, formatBytes, getEnv } = require("../lib/utils");
const { readMeta, extractExpiresAt } = require("../lib/meta");
const quota = require("../lib/quota");
const store = require("../lib/store");
const db = require("../lib/db");

async function handleStatus(req, res) {
  const q = quota.status();
  const maxFileBytes = getEnv("MAX_FILE_BYTES", 3006477107);
  const mediaTtlSeconds = getEnv("MEDIA_TTL_SECONDS", 86400);

  // Safety sync: if quota says 0 but DB has files, auto-correct from actual disk usage.
  // Prevents the admin page from showing 0 after server restarts or quota DB drift.
  if (q.usedBytes === 0) {
    const db = require("../lib/db");
    const rows = db.getDb().prepare("SELECT SUM(size) as total FROM files").get();
    if (rows && rows.total > 0) {
      quota.syncUsed(rows.total);
      q.usedBytes = rows.total;
      q.totalBytes = q.usedBytes + q.reservedBytes;
    }
  }

  res.json({
    ...q,
    maxFileBytes,
    mediaTtlSeconds,
    human_used: formatBytes(q.usedBytes),
    human_reserved: formatBytes(q.reservedBytes),
    human_total: formatBytes(q.maxTotalBytes),
  });
}

async function handleStats(req, res) {
  // Check cache
  const cached = db.kvGet("stats:cache");
  if (cached) {
    return res.json(JSON.parse(cached));
  }

  const q = quota.status();
  const maxFileBytes = getEnv("MAX_FILE_BYTES", 3006477107);
  const maxTotalBytes = getEnv("MAX_TOTAL_BYTES", 5368709120);
  const mediaTtlSeconds = getEnv("MEDIA_TTL_SECONDS", 86400);

  const now = Date.now();
  const nowSec = Math.floor(now / 1000);
  const day1 = nowSec + 86400;
  const day3 = nowSec + 3 * 86400;
  const day7 = nowSec + 7 * 86400;

  let fileCount = 0;
  let latestUploadAt = null;
  let totalBytes = 0;
  let expiredCount = 0;
  let expiring1d = 0;
  let expiring3d = 0;
  let expiring7d = 0;
  let nextExpiryAt = null;

  const listing = store.list({ limit: 10000 });
  for (const obj of listing.objects) {
    if (!obj.key) continue;
    const meta = await readMeta(obj.key);
    fileCount++;
    totalBytes += obj.size || 0;

    const uploaded = meta?.uploadedAt || null;
    if (uploaded) {
      const upTs = Date.parse(uploaded);
      if (upTs && (!latestUploadAt || upTs > Date.parse(latestUploadAt))) {
        latestUploadAt = uploaded;
      }
    }

    const expiresAt = meta?.expiresAt || null;
    if (expiresAt) {
      const expTs = Date.parse(expiresAt);
      if (!expTs) continue;
      const expSec = Math.floor(expTs / 1000);
      if (expSec <= nowSec) {
        expiredCount++;
      } else {
        if (!nextExpiryAt || expTs < Date.parse(nextExpiryAt)) {
          nextExpiryAt = expiresAt;
        }
        if (expSec <= day1) expiring1d++;
        else if (expSec <= day3) expiring3d++;
        else if (expSec <= day7) expiring7d++;
      }
    }
  }

  const result = {
    maxFileBytes,
    maxTotalBytes,
    mediaTtlSeconds,
    humanMaxFile: formatBytes(maxFileBytes),
    humanMaxTotal: formatBytes(maxTotalBytes),
    usedBytes: q.usedBytes,
    reservedBytes: q.reservedBytes,
    totalBytes,
    fileCount,
    latestUploadAt,
    expiredCount,
    expiring1d,
    expiring3d,
    expiring7d,
    nextExpiryAt,
  };

  // Cache for 60 seconds
  db.kvPut("stats:cache", JSON.stringify(result), { expirationTtl: 60 });
  res.json(result);
}

async function handleQuota(req, res) {
  const q = quota.status();
  res.json({
    usedBytes: q.usedBytes,
    reservedBytes: q.reservedBytes,
    totalBytes: q.usedBytes + q.reservedBytes,
    maxTotalBytes: q.maxTotalBytes,
    percent: q.percent,
    human_used: formatBytes(q.usedBytes),
    human_total: formatBytes(q.maxTotalBytes),
  });
}

module.exports = { handleStatus, handleStats, handleQuota };
