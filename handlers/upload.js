/**
 * 上传 handler
 */

const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const {
  PART_SIZE_BYTES, jsonResponse, errorResponse, textResponse,
  getEnv, randomId, sanitizeFilename, guessContentType,
  createToken, buildBaseUrl, buildTokenUrls, logError, usageRequest,
} = require("../lib/utils");
const { saveMeta, ensureShortCode } = require("../lib/meta");
const store = require("../lib/store");
const db = require("../lib/db");

// ── TTL 解析 ─────────────────────────────────────────────────────────────

function parseTtl(body) {
  const mediaTtlSeconds = getEnv("MEDIA_TTL_SECONDS", 86400);
  const minTtl = 3600;
  const maxTtl = 604800;

  if (body.expires_in !== undefined && body.expires_in !== null) {
    let seconds = Number(body.expires_in);
    if (!Number.isFinite(seconds) || seconds < minTtl) seconds = minTtl;
    if (seconds > maxTtl) seconds = maxTtl;
    return seconds;
  }
  if (body.days !== undefined && body.days !== null) {
    let days = Number(body.days);
    if (!Number.isFinite(days) || days < 1) days = 1;
    if (days > 7) days = 7;
    return days * 86400;
  }
  return mediaTtlSeconds;
}

// ── Upload Start ──────────────────────────────────────────────────────────

async function handleUploadStart(req, res) {
  const body = req.body || {};
  const filename = sanitizeFilename(String(body.filename || "file"));
  const size = Number(body.size || 0);
  const groupId = body.groupId ? sanitizeFilename(String(body.groupId)) : randomId();
  const contentType = String(body.contentType || "").trim() || guessContentType(filename);

  const maxFileBytes = getEnv("MAX_FILE_BYTES", 3006477107);
  const maxTotalBytes = getEnv("MAX_TOTAL_BYTES", 5368709120);
  const ttlSeconds = parseTtl(body);

  if (!Number.isFinite(size) || size <= 0) {
    return res.status(400).json({ error: "Invalid size" });
  }
  if (size > maxFileBytes) {
    return res.status(413).json({ error: "File too large" });
  }

  const uploadToken = randomId();
  // 预留配额
  const reserveRes = await usageRequest("/reserve", { token: uploadToken, size, maxTotalBytes });
  if (!reserveRes.ok) {
    if (reserveRes.status === 409) return res.status(409).json({ error: "Total storage limit reached" });
    return res.status(503).send("Usage unavailable");
  }

  const key = `${groupId}/${filename}`;
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  const uploadedAt = new Date().toISOString();

  const record = {
    key,
    size,
    groupId,
    expiresAt,
    uploadedAt,
    originalName: filename,
  };

  db.kvPut(`upload:${uploadToken}`, JSON.stringify(record), { expirationTtl: 86400 });

  const expiresAtMs = Date.parse(record.expiresAt);
  const expiresAtSeconds = Math.floor(expiresAtMs / 1000);
  const token = await createToken(process.env.TOKEN_SIGNING_SECRET, record.key, expiresAtSeconds);
  const urls = buildTokenUrls(req, record.key, token);

  res.status(200).json({
    key: record.key,
    groupId: record.groupId,
    uploadToken,
    mediaUrl: urls.mediaUrl,
    viewUrl: urls.viewUrl,
    downloadUrl: urls.downloadUrl,
    expiresAt: record.expiresAt,
    expires_in: Math.floor((Date.parse(record.expiresAt) - Date.now()) / 1000),
  });
}

// ── Upload Part ───────────────────────────────────────────────────────────

async function handleUploadPart(req, res) {
  let uploadToken, partNumber;
  let partData = null;

  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("application/json")) {
    const body = req.body || {};
    uploadToken = body.uploadToken || body.upload_token;
    partNumber = parseInt(body.partNumber || body.part_number);
  } else if (contentType.includes("multipart/form-data")) {
    uploadToken = req.body?.uploadToken || req.body?.upload_token;
    partNumber = parseInt(req.body?.partNumber || req.body?.part_number);
    if (req.file) {
      partData = fs.readFileSync(req.file.path);
      fs.unlinkSync(req.file.path); // 清理临时文件
    }
  }

  if (!uploadToken) return res.status(400).json({ error: "Missing uploadToken" });
  if (!Number.isFinite(partNumber) || partNumber < 1) return res.status(400).json({ error: "Invalid partNumber" });

  const raw = db.kvGet(`upload:${uploadToken}`);
  if (!raw) return res.status(404).json({ error: "Upload not found" });
  const record = JSON.parse(raw);

  // 如果没有从 formData 获取到数据，从 raw body 读取
  if (!partData && req.body && typeof req.body === "object" && !req.file) {
    // JSON body with base64 part data
    const b64 = req.body.part_data || req.body.data;
    if (b64) {
      partData = Buffer.from(b64, "base64");
    }
  }

  if (!partData && Buffer.isBuffer(req.body)) {
    partData = req.body;
  }

  if (!partData) return res.status(400).json({ error: "Missing part data" });

  // 存储分片到临时位置
  const partDir = path.join(process.env.STORE_DIR || path.join(__dirname, "..", "data", "files"), ".parts", uploadToken);
  fs.mkdirSync(partDir, { recursive: true });
  const partPath = path.join(partDir, `part_${String(partNumber).padStart(5, "0")}`);
  fs.writeFileSync(partPath, partData);

  // 生成 etag (MD5)
  const etag = crypto.createHash("md5").update(partData).digest("hex");

  res.json({ partNumber, etag });
}

// ── Upload Complete ───────────────────────────────────────────────────────

async function handleUploadComplete(req, res) {
  let uploadToken, parts;

  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("application/json")) {
    const body = req.body || {};
    uploadToken = body.uploadToken || body.upload_token;
    parts = body.parts;
  } else {
    uploadToken = req.query.uploadToken || req.query.upload_token;
  }

  if (!uploadToken) return res.status(400).json({ error: "Missing uploadToken" });

  const raw = db.kvGet(`upload:${uploadToken}`);
  if (!raw) return res.status(404).json({ error: "Upload not found" });
  const record = JSON.parse(raw);

  // 合并分片
  const partDir = path.join(process.env.STORE_DIR || path.join(__dirname, "..", "data", "files"), ".parts", uploadToken);
  const filePath = path.join(process.env.STORE_DIR || path.join(__dirname, "..", "data", "files"), record.key);
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  try {
    if (fs.existsSync(partDir)) {
      // 按 partNumber 排序合并
      const partFiles = fs.readdirSync(partDir)
        .filter(f => f.startsWith("part_"))
        .sort();

      const writeStream = fs.createWriteStream(filePath);
      for (const pf of partFiles) {
        const data = fs.readFileSync(path.join(partDir, pf));
        writeStream.write(data);
      }
      writeStream.end();

      // 等待写入完成
      await new Promise((resolve, reject) => {
        writeStream.on("finish", resolve);
        writeStream.on("error", reject);
      });

      // 清理分片目录
      fs.rmSync(partDir, { recursive: true, force: true });
    }
  } catch (error) {
    logError("Upload complete failed", error);
    throw error;
  }

  const finalSize = fs.existsSync(filePath) ? fs.statSync(filePath).size : record.size;

  // 写入元数据
  const meta = {
    key: record.key,
    originalName: record.originalName,
    size: finalSize,
    uploadedAt: record.uploadedAt,
    expiresAt: record.expiresAt,
    groupId: record.groupId,
    shortCode: null,
  };

  // 提交配额
  await usageRequest("/commit", { token: uploadToken });
  db.kvDelete(`upload:${uploadToken}`);

  // 清理缓存
  db.kvDelete("public:files");
  db.kvDelete("stats:cache");

  // 生成短链接
  const shortCode = await ensureShortCode(record.key, meta);
  if (shortCode) meta.shortCode = shortCode;
  else await saveMeta(record.key, meta);

  const expiresAtMs = Date.parse(record.expiresAt);
  const expiresAtSeconds = Math.floor(expiresAtMs / 1000);
  const token = await createToken(process.env.TOKEN_SIGNING_SECRET, record.key, expiresAtSeconds);
  const baseUrl = buildBaseUrl(req);
  const urls = buildTokenUrls(req, record.key, token);

  res.json({
    key: record.key,
    groupId: record.groupId,
    mediaUrl: urls.mediaUrl,
    viewUrl: urls.viewUrl,
    downloadUrl: urls.downloadUrl,
    shortUrl: shortCode ? `${baseUrl}/s/${shortCode}` : null,
    sharePageUrl: shortCode ? `${baseUrl}/share/${shortCode}` : null,
    directDlUrl: shortCode ? `${baseUrl}/d/${shortCode}` : null,
    shortCode,
    expiresAt: record.expiresAt,
    expires_in: Math.floor((Date.parse(record.expiresAt) - Date.now()) / 1000),
  });
}

// ── Upload Abort ──────────────────────────────────────────────────────────

async function handleUploadAbort(req, res) {
  let uploadToken, key;

  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("application/json")) {
    const body = req.body || {};
    uploadToken = body.uploadToken || body.upload_token;
    key = body.key;
  } else {
    uploadToken = req.query.uploadToken;
    key = req.query.key;
  }

  if (!uploadToken) return res.status(400).json({ error: "Missing uploadToken" });

  const raw = db.kvGet(`upload:${uploadToken}`);
  if (raw) {
    // 释放配额
    await usageRequest("/release", { token: uploadToken });
    db.kvDelete(`upload:${uploadToken}`);

    // 清理分片
    const partDir = path.join(process.env.STORE_DIR || path.join(__dirname, "..", "data", "files"), ".parts", uploadToken);
    if (fs.existsSync(partDir)) {
      fs.rmSync(partDir, { recursive: true, force: true });
    }
  }

  // 清理可能存在的文件
  if (key) {
    try { store.del(key); } catch (_) {}
  }

  res.json({ success: true });
}

// ── ShareX / 单文件直接上传 ───────────────────────────────────────────────

async function handleUploadShareX(req, res) {
  const maxFileBytes = getEnv("MAX_FILE_BYTES", 3006477107);
  const smallUploadMax = Math.min(25 * 1024 * 1024, maxFileBytes);

  if (!req.file) {
    return res.status(400).json({ error: "Missing file field" });
  }

  const buffer = fs.readFileSync(req.file.path);
  const size = buffer.length;
  const filename = sanitizeFilename(req.file.originalname || "file");
  const fileType = req.file.mimetype || guessContentType(filename);

  // 清理临时文件
  fs.unlinkSync(req.file.path);

  if (size === 0) return res.status(400).json({ error: "Empty file" });
  if (size > smallUploadMax) {
    return res.status(413).json({
      success: false,
      error: "File too large for one-shot upload",
      max_bytes: smallUploadMax,
      hint: "Use /api/upload/init for larger files",
    });
  }
  if (size > maxFileBytes) return res.status(413).json({ error: "File too large" });

  // 预留和提交配额
  const uploadToken = randomId();
  const reserveRes = await usageRequest("/reserve", {
    token: uploadToken,
    size,
    maxTotalBytes: getEnv("MAX_TOTAL_BYTES", 5368709120),
  });
  if (!reserveRes.ok) {
    if (reserveRes.status === 409) return res.status(409).json({ error: "Total storage limit reached" });
    return res.status(503).send("Usage unavailable");
  }

  const groupId = randomId();
  const ttlSeconds = getEnv("MEDIA_TTL_SECONDS", 86400);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  const uploadedAt = new Date().toISOString();
  const key = `${groupId}/${filename}`;

  // 写入文件
  await store.put(key, buffer, {
    httpMetadata: { contentType: fileType, contentDisposition: `inline; filename="${filename}"` },
    customMetadata: { expiresAt, uploadedAt, groupId, originalName: filename, size: String(size) },
  });

  await usageRequest("/commit", { token: uploadToken });

  // 清理缓存
  db.kvDelete("public:files");
  db.kvDelete("stats:cache");

  const meta = {
    key, originalName: filename, size, uploadedAt, expiresAt, groupId, shortCode: null,
  };
  const shortCode = await ensureShortCode(key, meta);
  if (shortCode) meta.shortCode = shortCode;
  else await saveMeta(key, meta);

  const expiresAtMs = Date.parse(expiresAt);
  const expiresAtSeconds = Math.floor(expiresAtMs / 1000);
  const token = await createToken(process.env.TOKEN_SIGNING_SECRET, key, expiresAtSeconds);
  const urls = buildTokenUrls(req, key, token);
  const baseUrl = buildBaseUrl(req);

  res.json({
    success: true,
    url: shortCode ? `${baseUrl}/s/${shortCode}` : urls.viewUrl,
    filename,
    key,
    size,
    human_size: require("../lib/utils").formatBytes(size),
    content_type: fileType,
    expires_at: expiresAt,
    short_code: shortCode,
    view_url: urls.viewUrl,
    download_url: urls.downloadUrl,
  });
}

module.exports = {
  handleUploadStart, handleUploadPart, handleUploadComplete,
  handleUploadAbort, handleUploadShareX,
};
