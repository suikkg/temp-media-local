/**
 * 媒体/分享/查看 handler
 */

const {
  jsonResponse, errorResponse, htmlResponse, sanitizeHeaderValue,
  guessContentType, verifyToken, createToken, buildBaseUrl, buildTokenUrls,
  parseRangeHeader, rewriteM3U8, formatRemainingSeconds, getEnv, formatBytes,
} = require("../lib/utils");
const { getMetaForKey, extractExpiresAt, deleteObjectAndMeta, resolveShortCode } = require("../lib/meta");
const { viewPage, sharePage } = require("../templates/pages");
const store = require("../lib/store");
const db = require("../lib/db");
const { getFileExtra, checkGrant } = require("../lib/filepass");
const { getTrustedIp } = require("../lib/ip");

/**
 * 密码保护检查: 文件设了密码且请求未持有有效授权 → 401
 */
async function requireFileAccess(req, res, key) {
  const extra = await getFileExtra(key);
  if (extra.password && !checkGrant(req, key)) {
    res.status(401).json({
      error: "Password required",
      hint: "Call POST /api/files/verify-password with {key, password} to obtain access",
    });
    return false;
  }
  return true;
}

// ── Media (流式访问) ─────────────────────────────────────────────────────

async function handleMedia(req, res) {
  const key = decodeURIComponent(req.path.replace("/media/", ""));
  const token = req.query.token;
  if (!key || !token) return res.status(401).json({ error: "Missing token" });

  const verified = await verifyToken(process.env.TOKEN_SIGNING_SECRET, token, key);
  if (!verified) return res.status(403).json({ error: "Invalid token" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  // 密码保护: 有密码且未授权则拒绝
  if (!(await requireFileAccess(req, res, key))) return;

  const meta = await getMetaForKey(key, head);
  const expiresAt = extractExpiresAt(meta, head);
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
    await deleteObjectAndMeta(key, head, meta);
    return res.status(410).json({ error: "Expired" });
  }

  const contentType = head.httpMetadata?.contentType || "";
  const isPlaylist = key.toLowerCase().endsWith(".m3u8") || contentType.includes("mpegurl");

  if (isPlaylist) {
    const object = store.get(key);
    if (!object) return res.status(404).json({ error: "Not found" });
    const body = rewriteM3U8(await object.text(), token);
    res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Range,Content-Type");
    return res.status(200).send(body);
  }

  const rangeHeader = req.headers.range;
  let range = null;
  if (rangeHeader) {
    range = parseRangeHeader(rangeHeader, head.size);
    if (!range) {
      res.setHeader("Content-Range", `bytes */${head.size}`);
      return res.status(416).end();
    }
  }

  const filePath = require("path").join(
    process.env.STORE_DIR || require("path").join(__dirname, "..", "data", "files"),
    key.replace(/\.\./g, "").replace(/[^A-Za-z0-9._\-\/]/g, "_")
  );

  const fs = require("fs");
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Not found" });

  const extType = guessContentType(key);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Range,Content-Type");

  if (extType !== "application/octet-stream") {
    res.setHeader("Content-Type", extType);
  } else if (contentType) {
    res.setHeader("Content-Type", contentType);
  }

  if (req.query.download === "1") {
    const filename = meta?.originalName || key.split("/").pop() || "file";
    res.setHeader("Content-Disposition", `attachment; filename="${sanitizeHeaderValue(filename)}"`);
  }

  const stat = fs.statSync(filePath);
  if (range) {
    const end = Math.min(range.end, stat.size - 1);
    res.setHeader("Content-Range", `bytes ${range.start}-${end}/${stat.size}`);
    res.setHeader("Content-Length", String(end - range.start + 1));
    res.status(206);
    const stream = fs.createReadStream(filePath, { start: range.start, end });
    stream.pipe(res);
  } else {
    res.setHeader("Content-Length", String(stat.size));
    res.status(200);
    fs.createReadStream(filePath).pipe(res);
  }
}

// ── View (预览页) ────────────────────────────────────────────────────────

async function handleView(req, res) {
  const key = decodeURIComponent(req.path.replace("/view/", ""));
  const token = req.query.token;
  if (!key || !token) return res.status(401).json({ error: "Missing token" });

  const verified = await verifyToken(process.env.TOKEN_SIGNING_SECRET, token, key);
  if (!verified) return res.status(403).json({ error: "Invalid token" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  // 密码保护
  if (!(await requireFileAccess(req, res, key))) return;

  const meta = await getMetaForKey(key, head);
  const expiresAt = extractExpiresAt(meta, head);
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
    await deleteObjectAndMeta(key, head, meta);
    return res.status(410).json({ error: "Expired" });
  }

  const baseUrl = buildBaseUrl(req);
  const encodedKey = encodeURIComponent(key);
  const encodedToken = encodeURIComponent(token);
  const mediaUrl = `${baseUrl}/media/${encodedKey}?token=${encodedToken}`;
  const downloadUrl = `${mediaUrl}&download=1`;
  const derivedType = guessContentType(key);
  const contentType = derivedType !== "application/octet-stream" ? derivedType : (head.httpMetadata?.contentType || "application/octet-stream");
  const isPlaylist = key.toLowerCase().endsWith(".m3u8") || contentType.includes("mpegurl");
  const isImage = contentType.startsWith("image/");
  const isAudio = contentType.startsWith("audio/");
  const isVideo = contentType.startsWith("video/") || contentType.includes("mpegurl");
  const isMedia = isImage || isVideo || isAudio || isPlaylist;
  const name = meta?.originalName || key.split("/").pop();
  const size = meta?.size || head.size;

  res.status(200).send(viewPage({ mediaUrl, downloadUrl, name, contentType, isPlaylist, isImage, isAudio, isMedia, size }));
}

// ── Direct Download ──────────────────────────────────────────────────────

async function handleDirectDownload(req, res) {
  const code = decodeURIComponent(req.path.replace("/d/", ""));
  if (!code) return res.status(404).json({ error: "Not found" });

  const key = await resolveShortCode(code);
  if (!key) return res.status(404).json({ error: "Not found" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  const meta = await getMetaForKey(key, head);
  const expiresAt = extractExpiresAt(meta, head);
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
    await deleteObjectAndMeta(key, head, meta);
    return res.status(410).json({ error: "Expired" });
  }

  // 密码保护: 有密码且未授权则拒绝
  if (!(await requireFileAccess(req, res, key))) return;

  // 自定义最大下载次数限制
  const extra = await getFileExtra(key);
  if (extra.maxDownloads) {
    const dlmKey = `dlm:${code}`;
    const dlmCount = Number(db.kvGet(dlmKey)) || 0;
    if (dlmCount >= extra.maxDownloads) {
      return res.status(429).json({ error: "Download limit reached for this file" });
    }
  }

  // 可信 IP 限速(防伪造 XFF 绕过)
  const ip = getTrustedIp(req);
  const rateKey = `dl:${ip}`;
  const count = Number(db.kvGet(rateKey)) || 0;
  if (count >= 100) return res.status(429).json({ error: "Rate limit exceeded" });

  const fileKey = `dlf:${code}`;
  const fileCount = Number(db.kvGet(fileKey)) || 0;
  if (fileCount >= 200) return res.status(429).json({ error: "Download limit for this file reached" });

  db.kvPut(rateKey, String(count + 1), { expirationTtl: 3600 });
  db.kvPut(fileKey, String(fileCount + 1), { expirationTtl: 604800 });
  if (extra.maxDownloads) {
    const dlmKey = `dlm:${code}`;
    db.kvPut(dlmKey, String((Number(db.kvGet(dlmKey)) || 0) + 1), { expirationTtl: 604800 });
  }

  const filePath = require("path").join(
    process.env.STORE_DIR || require("path").join(__dirname, "..", "data", "files"),
    key.replace(/\.\./g, "").replace(/[^A-Za-z0-9._\-\/]/g, "_")
  );
  const fs = require("fs");
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Not found" });

  const filename = meta?.originalName || key.split("/").pop() || "file";
  const extType = guessContentType(key);
  if (extType !== "application/octet-stream") {
    res.setHeader("Content-Type", extType);
  }
  res.setHeader("Content-Disposition", `attachment; filename="${sanitizeHeaderValue(filename)}"`);
  res.setHeader("Cache-Control", "public, max-age=3600");

  const stat = fs.statSync(filePath);
  res.setHeader("Content-Length", String(stat.size));
  fs.createReadStream(filePath).pipe(res);
}

// ── Share Page ───────────────────────────────────────────────────────────

async function handleSharePage(req, res) {
  const code = decodeURIComponent(req.path.replace("/share/", ""));
  if (!code) return res.status(404).json({ error: "Not found" });

  const key = await resolveShortCode(code);
  if (!key) return res.status(404).json({ error: "Not found" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  const meta = await getMetaForKey(key, head);
  const expiresAt = extractExpiresAt(meta, head);
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
    await deleteObjectAndMeta(key, head, meta);
    return res.status(410).json({ error: "Expired" });
  }

  const expiresAtMs = expiresAt ? Date.parse(expiresAt) : null;
  const expiresAtSeconds = Number.isFinite(expiresAtMs)
    ? Math.floor(expiresAtMs / 1000)
    : Math.floor(Date.now() / 1000) + getEnv("MEDIA_TTL_SECONDS", 86400);
  const token = await createToken(process.env.TOKEN_SIGNING_SECRET, key, expiresAtSeconds);
  const urls = buildTokenUrls(req, key, token);
  const baseUrl = buildBaseUrl(req);

  // 密码保护
  if (!(await requireFileAccess(req, res, key))) return;

  res.send(sharePage({
    name: meta?.originalName || key.split("/").pop(),
    size: meta?.size || head.size,
    uploadedAt: meta?.uploadedAt || head.customMetadata?.uploadedAt,
    expiresAt,
    remaining: formatRemainingSeconds(Number.isFinite(expiresAtMs) ? Math.floor((expiresAtMs - Date.now()) / 1000) : null),
    shareUrl: `${baseUrl}/s/${code}`,
    directDlUrl: `${baseUrl}/d/${code}`,
    viewUrl: urls.viewUrl,
    downloadUrl: urls.downloadUrl,
  }));
}

// ── Short Preview (302 redirect) ─────────────────────────────────────────

async function handleShortPreview(req, res) {
  const code = decodeURIComponent(req.path.replace("/s/", ""));
  if (!code) return res.status(404).json({ error: "Not found" });

  const key = await resolveShortCode(code);
  if (!key) return res.status(404).json({ error: "Not found" });

  const head = store.head(key);
  if (!head) return res.status(404).json({ error: "Not found" });

  const meta = await getMetaForKey(key, head);
  const expiresAt = extractExpiresAt(meta, head);
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
    await deleteObjectAndMeta(key, head, meta);
    return res.status(410).json({ error: "Expired" });
  }

  const expiresAtMs = expiresAt ? Date.parse(expiresAt) : null;
  const expiresAtSeconds = Number.isFinite(expiresAtMs)
    ? Math.floor(expiresAtMs / 1000)
    : Math.floor(Date.now() / 1000) + getEnv("MEDIA_TTL_SECONDS", 86400);
  const token = await createToken(process.env.TOKEN_SIGNING_SECRET, key, expiresAtSeconds);
  const urls = buildTokenUrls(req, key, token);

  // 密码保护: 有密码且未授权则拒绝, 不跳转
  if (!(await requireFileAccess(req, res, key))) return;

  res.setHeader("Cache-Control", "no-store, must-revalidate");
  res.redirect(302, urls.viewUrl);
}

module.exports = { handleMedia, handleView, handleDirectDownload, handleSharePage, handleShortPreview };
