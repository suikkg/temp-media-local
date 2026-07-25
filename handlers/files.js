/**
 * 文件管理 handler
 */

const {
  jsonResponse, errorResponse, formatBytes, escapeHtml,
  createToken, buildBaseUrl, buildTokenUrls, getEnv,
} = require("../lib/utils");
const {
  readMeta, buildMetaFromHead, getMetaForKey,
  extractExpiresAt, ensureShortCode, deleteObjectAndMeta, deleteMeta,
  batchGetMetadata,
} = require("../lib/meta");
const { getVisitorToken, getClientIp, checkOwnership } = require("../lib/visitor");
const { rateLimit } = require("../lib/ratelimit");
const store = require("../lib/store");
const db = require("../lib/db");

// ── 列表 ──────────────────────────────────────────────────────────────────

async function handleFilesList(req, res) {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const cursor = req.query.cursor || undefined;
  const listing = store.list({ cursor, limit });
  const baseUrl = buildBaseUrl(req);
  const now = Date.now();

  const keys = listing.objects.map(obj => obj.key);
  const { metaMap, headMap } = await batchGetMetadata(keys);

  const items = [];
  for (const obj of listing.objects) {
    const meta = metaMap.get(obj.key);
    const head = headMap.get(obj.key);
    if (!meta && !head) continue;
    const combined = meta || buildMetaFromHead(obj.key, head);
    const expiresAt = extractExpiresAt(combined, head);
    const expiresAtMs = expiresAt ? Date.parse(expiresAt) : null;
    const expired = Number.isFinite(expiresAtMs) && expiresAtMs <= now;

    let viewUrl = null, directUrl = null, downloadUrl = null;
    if (!expired) {
      const expiresAtSeconds = Number.isFinite(expiresAtMs)
        ? Math.floor(expiresAtMs / 1000)
        : Math.floor(Date.now() / 1000) + getEnv("MEDIA_TTL_SECONDS", 86400);
      const token = await createToken(process.env.TOKEN_SIGNING_SECRET, obj.key, expiresAtSeconds);
      const urls = buildTokenUrls(req, obj.key, token);
      viewUrl = urls.viewUrl;
      directUrl = urls.mediaUrl;
      downloadUrl = urls.downloadUrl;
    }
    const shortCode = combined.shortCode || null;
    items.push({
      key: obj.key,
      filename: combined.originalName || obj.key.split("/").pop(),
      size: combined.size || (head ? head.size : 0),
      uploadedAt: combined.uploadedAt || (head ? head.customMetadata?.uploadedAt : null),
      expiresAt,
      remainingSeconds: Number.isFinite(expiresAtMs) ? Math.floor((expiresAtMs - now) / 1000) : null,
      viewUrl, directUrl, downloadUrl, shortCode,
      shortUrl: shortCode ? `${baseUrl}/s/${shortCode}` : null,
      sharePageUrl: shortCode ? `${baseUrl}/share/${shortCode}` : null,
      directDlUrl: shortCode ? `${baseUrl}/d/${shortCode}` : null,
      expired,
    });
  }

  res.json({
    items,
    cursor: listing.truncated ? listing.cursor : null,
    hasMore: listing.truncated,
  });
}

// ── 删除 ──────────────────────────────────────────────────────────────────

async function handleFilesDelete(req, res) {
  const { key } = req.body || {};
  if (!key) return res.status(400).json({ error: "Missing key" });

  const head = store.head(key);
  const meta = await readMeta(key);
  if (!head) {
    await deleteMeta(key);
    db.kvDelete("public:files");
    db.kvDelete("stats:cache");
    return res.status(404).json({ error: "Not found" });
  }

  await deleteObjectAndMeta(key, head, meta);
  db.kvDelete("public:files");
  db.kvDelete("stats:cache");
  res.json({ ok: true });
}

// ── 延期 ──────────────────────────────────────────────────────────────────

async function handleFilesExtend(req, res) {
  const { key, days } = req.body || {};
  if (!key) return res.status(400).json({ error: "Missing key" });
  if (![1, 3, 5].includes(Number(days))) return res.status(400).json({ error: "Invalid days" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  const meta = (await getMetaForKey(key, head)) || buildMetaFromHead(key, head);
  const currentExpiresAt = extractExpiresAt(meta, head);
  const baseMs = Math.max(Date.now(), currentExpiresAt ? Date.parse(currentExpiresAt) : Date.now());
  const newExpiresAt = new Date(baseMs + Number(days) * 86400 * 1000).toISOString();

  const nextMeta = {
    ...meta, key,
    originalName: meta.originalName || key.split("/").pop(),
    size: meta.size || head.size,
    uploadedAt: meta.uploadedAt || head.customMetadata?.uploadedAt,
    expiresAt: newExpiresAt,
  };
  await require("../lib/meta").saveMeta(key, nextMeta);
  res.json({ expiresAt: newExpiresAt });
}

// ── 缩短 ──────────────────────────────────────────────────────────────────

async function handleFilesShorten(req, res) {
  const { key } = req.body || {};
  if (!key) return res.status(400).json({ error: "Missing key" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  const meta = (await getMetaForKey(key, head)) || buildMetaFromHead(key, head);
  const shortCode = await ensureShortCode(key, meta);
  if (!shortCode) return res.status(500).json({ error: "Short link unavailable" });

  const baseUrl = buildBaseUrl(req);
  res.json({ shortCode, shareUrl: `${baseUrl}/s/${shortCode}` });
}

// ── 公开文件列表 ──────────────────────────────────────────────────────────

async function handlePublicFiles(req, res) {
  const cached = db.kvGet("public:files");
  if (cached) {
    return res.json(JSON.parse(cached));
  }

  const baseUrl = buildBaseUrl(req);
  const now = Date.now();
  const items = [];

  const store = require("../lib/store");
  const listing = store.list({ limit: 1000 });

  for (const obj of listing.objects) {
    if (!obj.key) continue;
    const meta = await readMeta(obj.key);
    if (!meta) continue;
    const shortCode = meta.shortCode;
    if (!shortCode) continue;
    const expiresAt = meta.expiresAt || null;
    const expiresAtMs = expiresAt ? Date.parse(expiresAt) : null;
    if (Number.isFinite(expiresAtMs) && expiresAtMs <= now) continue;

    items.push({
      key: obj.key,
      filename: meta.originalName || obj.key.split("/").pop(),
      size: meta.size || obj.size || 0,
      uploadedAt: meta.uploadedAt || null,
      shortUrl: `${baseUrl}/s/${shortCode}`,
      directDlUrl: `${baseUrl}/d/${shortCode}`,
    });
  }

  items.sort((a, b) => {
    const aTime = a.uploadedAt ? Date.parse(a.uploadedAt) : 0;
    const bTime = b.uploadedAt ? Date.parse(b.uploadedAt) : 0;
    return bTime - aTime;
  });

  const result = { items };
  db.kvPut("public:files", JSON.stringify(result), { expirationTtl: 900 });
  res.json(result);
}

// ── 文件级密码 & max-downloads ──────────────────────────────────────────

const crypto = require("crypto");

function fileExtraKey(key) { return `file:extra:${key}`; }

async function getFileExtra(key) {
  const raw = db.kvGet(fileExtraKey(key));
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (_) { return {}; }
}

async function saveFileExtra(key, extra) {
  db.kvPut(fileExtraKey(key), JSON.stringify(extra), { expirationTtl: 90 * 86400 });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  const hashBytes = new Uint8Array(bits);
  const saltHex = Buffer.from(salt).toString("hex");
  const hashHex = Buffer.from(hashBytes).toString("hex");
  return `pbkdf2:${saltHex}:${hashHex}`;
}

async function verifyPasswordHash(password, stored) {
  if (!stored || !stored.startsWith("pbkdf2:")) return false;
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const salt = Buffer.from(parts[1], "hex");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  const hashHex = Buffer.from(new Uint8Array(bits)).toString("hex");
  return hashHex === parts[2];
}

function requireOwnership(req, extra) {
  if (!checkOwnership(req, extra)) {
    return { status: 403, body: { error: "Not authorized — ownership check failed" } };
  }
  return null;
}

async function handleFilePassword(req, res) {
  const rl = await rateLimit(req, "file:password", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = decodeURIComponent(req.path.replace("/api/files/", "").replace("/password", ""));
  const extra = await getFileExtra(key);
  const err = requireOwnership(req, extra);
  if (err) return res.status(err.status).json(err.body);

  const pw = String(req.body?.password || "");
  if (pw.length < 4 || pw.length > 100) return res.status(422).json({ error: "Password must be 4-100 characters" });

  extra.password = await hashPassword(pw);
  await saveFileExtra(key, extra);
  res.json({ success: true });
}

async function handleFileRemovePassword(req, res) {
  const rl = await rateLimit(req, "file:password", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = decodeURIComponent(req.path.replace("/api/files/", "").replace("/password", ""));
  const extra = await getFileExtra(key);
  const err = requireOwnership(req, extra);
  if (err) return res.status(err.status).json(err.body);

  delete extra.password;
  await saveFileExtra(key, extra);
  res.json({ success: true });
}

async function handleFileVerifyPassword(req, res) {
  const rl = await rateLimit(req, "file:verify-pw", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = decodeURIComponent(req.path.replace("/api/files/", "").replace("/verify-password", ""));
  const extra = await getFileExtra(key);
  if (!extra.password) return res.json({ success: true, has_password: false });

  const pw = String(req.body?.password || "");
  if (await verifyPasswordHash(pw, extra.password)) {
    return res.json({ success: true });
  }
  res.status(401).json({ error: "Incorrect password" });
}

async function handleFileMaxDownloads(req, res) {
  const rl = await rateLimit(req, "file:max-dl", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = decodeURIComponent(req.path.replace("/api/files/", "").replace("/max-downloads", ""));
  const extra = await getFileExtra(key);
  const err = requireOwnership(req, extra);
  if (err) return res.status(err.status).json(err.body);

  const max = req.body?.max_downloads === null || req.body?.max_downloads === undefined
    ? null : parseInt(req.body.max_downloads);
  if (max !== null && (isNaN(max) || max < 1 || max > 1000)) {
    return res.status(422).json({ error: "max_downloads must be 1-1000 or null" });
  }

  if (max !== null && max <= (extra.downloadCount || 0)) {
    return res.status(422).json({ error: "max_downloads must exceed current download count" });
  }
  extra.maxDownloads = max;
  await saveFileExtra(key, extra);
  res.json({ success: true, max_downloads: extra.maxDownloads });
}

module.exports = {
  handleFilesList, handleFilesDelete, handleFilesExtend, handleFilesShorten,
  handlePublicFiles, handleFilePassword, handleFileRemovePassword,
  handleFileVerifyPassword, handleFileMaxDownloads,
};
