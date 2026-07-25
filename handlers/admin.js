/**
 * 管理接口 handler
 */

const { jsonResponse, errorResponse, formatBytes, getEnv } = require("../lib/utils");
const quota = require("../lib/quota");

async function handleStatus(req, res) {
  const q = quota.status();
  res.json({
    ...q,
    human_used: formatBytes(q.usedBytes),
    human_reserved: formatBytes(q.reservedBytes),
    human_total: formatBytes(q.maxTotalBytes),
  });
}

async function handleStats(req, res) {
  const q = quota.status();
  const maxFileBytes = getEnv("MAX_FILE_BYTES", 3006477107);
  const maxTotalBytes = getEnv("MAX_TOTAL_BYTES", 5368709120);
  const mediaTtlSeconds = getEnv("MEDIA_TTL_SECONDS", 86400);

  res.json({
    maxFileBytes,
    maxTotalBytes,
    mediaTtlSeconds,
    humanMaxFile: formatBytes(maxFileBytes),
    humanMaxTotal: formatBytes(maxTotalBytes),
    usage: q,
  });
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
