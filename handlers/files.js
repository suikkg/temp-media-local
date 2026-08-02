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
const { getVisitorToken, checkOwnership } = require("../lib/visitor");
const { rateLimit } = require("../lib/ratelimit");
const {
  getFileExtra, saveFileExtra, hashPassword, verifyPasswordHash,
  createGrant, grantCookieHeader,
} = require("../lib/filepass");
const store = require("../lib/store");
const db = require("../lib/db");

// ── 列表 ──────────────────────────────────────────────────────────────────

async function handleFilesList(req, res) {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const cursor = req.query.cursor || undefined;
  const categoryFilter = req.query.category || null;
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
    const expired = expiresAtMs && Number.isFinite(expiresAtMs) && expiresAtMs <= now;
    const category = combined?.category || combined?.extra?.category || "other";
    const permanent = combined?.permanent || combined?.extra?.permanent || false;

    // Category filter
    if (categoryFilter && category !== categoryFilter) continue;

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
      category,
      permanent,
    });
  }

  // Sort by uploadedAt descending (newest first) — store.list() returns
  // filesystem order which is unpredictable. Without sorting, newer uploads
  // with the same filename get buried in the list.
  items.sort((a, b) => {
    const aT = a.uploadedAt ? new Date(a.uploadedAt).getTime() : 0;
    const bT = b.uploadedAt ? new Date(b.uploadedAt).getTime() : 0;
    return bT - aT;
  });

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
  // Also clear category-specific caches
  const kvList = db.kvList({ prefix: "public:files:" });
  for (const item of kvList) {
    db.kvDelete(item.name);
  }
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

// ── 永久保留 ──────────────────────────────────────────────────────────────

async function handleFilesPermanent(req, res) {
  const { key } = req.body || {};
  if (!key) return res.status(400).json({ error: "Missing key" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  const meta = (await getMetaForKey(key, head)) || buildMetaFromHead(key, head);

  const nextMeta = {
    ...meta, key,
    originalName: meta.originalName || key.split("/").pop(),
    size: meta.size || head.size,
    uploadedAt: meta.uploadedAt || head.customMetadata?.uploadedAt,
    expiresAt: null,
    permanent: true,
  };
  await require("../lib/meta").saveMeta(key, nextMeta);

  // Clear caches
  db.kvDelete("public:files");
  const kvList2 = db.kvList({ prefix: "public:files:" });
  for (const item of kvList2) {
    db.kvDelete(item.name);
  }
  db.kvDelete("stats:cache");

  res.json({ ok: true, permanent: true, expiresAt: null });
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

async function listPublicFiles(req) {
  const categoryFilter = req.query?.category || null;
  const sortBy = req.query?.sort || "newest"; // newest | oldest | largest | smallest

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
    // Only skip truly expired files; permanent files (no expiresAt) pass through
    if (expiresAtMs && Number.isFinite(expiresAtMs) && expiresAtMs <= now) continue;

    const category = meta.category || meta.extra?.category || ((require("../lib/utils").detectCategory)(meta.originalName || obj.key));
    if (categoryFilter && category !== categoryFilter) continue;

    items.push({
      key: obj.key,
      filename: meta.originalName || obj.key.split("/").pop(),
      size: meta.size || obj.size || 0,
      uploadedAt: meta.uploadedAt || null,
      expiresAt,
      permanent: meta.permanent || meta.extra?.permanent || false,
      category,
      shortUrl: `${baseUrl}/s/${shortCode}`,
      directDlUrl: `${baseUrl}/d/${shortCode}`,
    });
  }

  // Sort
  items.sort((a, b) => {
    switch (sortBy) {
      case "oldest": {
        const aT = a.uploadedAt ? Date.parse(a.uploadedAt) : 0;
        const bT = b.uploadedAt ? Date.parse(b.uploadedAt) : 0;
        return aT - bT;
      }
      case "largest": return b.size - a.size;
      case "smallest": return a.size - b.size;
      default: { // newest
        const aT = a.uploadedAt ? Date.parse(a.uploadedAt) : 0;
        const bT = b.uploadedAt ? Date.parse(b.uploadedAt) : 0;
        return bT - aT;
      }
    }
  });

  return items;
}

async function handlePublicFiles(req, res) {
  const cacheKey = "public:files:" + (req.query.category || "all") + ":" + (req.query.sort || "newest");
  const cached = db.kvGet(cacheKey);
  if (cached) {
    return res.json(JSON.parse(cached));
  }

  const items = await listPublicFiles(req);
  const result = { items };
  db.kvPut(cacheKey, JSON.stringify(result), { expirationTtl: 60 });
  res.json({ items });
}

// ── 文件级密码 & max-downloads ──────────────────────────────────────────

/**
 * 提取目标 key: 优先 body.key(新路由), 兼容旧 :key 路径形式
 */
function extractKey(req) {
  if (req.body && typeof req.body.key === "string" && req.body.key) return req.body.key;
  const p = req.path.replace("/api/files/", "");
  return decodeURIComponent(p.replace("/password", "").replace("/verify-password", "").replace("/max-downloads", ""));
}

async function requireOwnership(req, extra) {
  if (!(await checkOwnership(req, extra))) {
    return { status: 403, body: { error: "Not authorized — ownership check failed" } };
  }
  return null;
}

async function handleFilePassword(req, res) {
  const rl = await rateLimit(req, "file:password", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = extractKey(req);
  const extra = await getFileExtra(key);
  const err = await requireOwnership(req, extra);
  if (err) return res.status(err.status).json(err.body);

  // 文件必须存在(防止创建孤儿 extra 记录)
  if (!store.head(key)) return res.status(404).json({ error: "Not found" });

  const pw = String(req.body?.password || "");
  if (pw.length < 4 || pw.length > 100) return res.status(422).json({ error: "Password must be 4-100 characters" });

  extra.password = await hashPassword(pw);
  await saveFileExtra(key, extra);
  res.json({ success: true });
}

async function handleFileRemovePassword(req, res) {
  const rl = await rateLimit(req, "file:password", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = extractKey(req);
  const extra = await getFileExtra(key);
  const err = await requireOwnership(req, extra);
  if (err) return res.status(err.status).json(err.body);

  // 文件必须存在
  if (!store.head(key)) return res.status(404).json({ error: "Not found" });

  delete extra.password;
  await saveFileExtra(key, extra);
  res.json({ success: true });
}

async function handleFileVerifyPassword(req, res) {
  const rl = await rateLimit(req, "file:verify-pw", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = extractKey(req);
  const extra = await getFileExtra(key);
  if (!extra.password) return res.json({ success: true, has_password: false });

  const pw = String(req.body?.password || "");
  if (await verifyPasswordHash(pw, extra.password)) {
    // 签发访问授权, 下载/分享路径凭此放行
    const grant = createGrant(key);
    res.setHeader("Set-Cookie", grantCookieHeader(grant));
    return res.json({ success: true, has_password: true });
  }
  res.status(401).json({ error: "Incorrect password" });
}

async function handleFileMaxDownloads(req, res) {
  const rl = await rateLimit(req, "file:max-dl", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const key = extractKey(req);
  const extra = await getFileExtra(key);
  const err = await requireOwnership(req, extra);
  if (err) return res.status(err.status).json(err.body);

  // 文件必须存在
  if (!store.head(key)) return res.status(404).json({ error: "Not found" });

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
  handleFilesList, handleFilesDelete, handleFilesExtend, handleFilesPermanent, handleFilesShorten,
  handlePublicFiles, listPublicFiles,
  handleFilePassword, handleFileRemovePassword,
  handleFileVerifyPassword, handleFileMaxDownloads,
};
