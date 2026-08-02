/**
 * 上传 handler
 */

const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const fsp = fs.promises;
const { pipeline } = require("stream/promises");
const { createReadStream, createWriteStream } = require("fs");
const {
  PART_SIZE_BYTES, jsonResponse, errorResponse, textResponse,
  getEnv, randomId, sanitizeFilename, guessContentType, detectCategory,
  createToken, buildBaseUrl, buildTokenUrls, logError, usageRequest,
} = require("../lib/utils");
const { saveMeta, ensureShortCode } = require("../lib/meta");
const store = require("../lib/store");
const db = require("../lib/db");
const { getTrustedIp } = require("../lib/ip");
const { generateVisitorToken } = require("../lib/visitor");
const { r2Enabled, makeR2Key, uploadObject, publicUrl, invalidateListCache } = require("../lib/r2");

// ── TTL 解析 ─────────────────────────────────────────────────────────────

function parseTtl(body) {
  // permanent: never expires
  if (body.permanent || body.expires_in === 0 || body.expires_in === -1) {
    return 0; // 0 means never expire
  }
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
  const originalName = String(body.filename || "file");
  const filename = sanitizeFilename(originalName);
  const size = Number(body.size || 0);

  // 可选 PoW 门槛(UPLOAD_REQUIRE_POW=true 时生效):
  // 客户端需提供 nonce, 使 sha256(nonce:filename:size) 前 12bit 为 0
  if (getEnv("UPLOAD_REQUIRE_POW", false)) {
    const pow = String(body.pow || "");
    const nonce = String(body.nonce || "");
    const digest = crypto.createHash("sha256").update(`${nonce}:${originalName}:${size}`).digest("hex");
    if (pow !== digest || digest.slice(0, 3) !== "000") {
      return res.status(422).json({ error: "PoW required: sha256(nonce:filename:size) with 12 leading zero bits" });
    }
  }

  const groupId = body.groupId ? sanitizeFilename(String(body.groupId)) : randomId();
  const contentType = String(body.contentType || "").trim() || guessContentType(filename);
  // 是否同步到 R2 图床（前端可选）
  const toR2 = body.toR2 === true || body.toR2 === "true" || (getEnv("R2_SYNC_DEFAULT", false) && body.toR2 !== false);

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
  const isPermanent = ttlSeconds === 0;
  const expiresAt = isPermanent ? null : new Date(Date.now() + ttlSeconds * 1000).toISOString();
  const uploadedAt = new Date().toISOString();
  const category = body.category || detectCategory(originalName);

  // 记录上传者身份(服务端生成, 不信任客户端):
  //   visitorToken — 由 init 响应返回, 设置密码时通过 X-Visitor-Token 头携带
  //   creatorIp    — 可信客户端 IP
  const visitorToken = generateVisitorToken();
  const creatorIp = getTrustedIp(req);

  const record = {
    key,
    size,
    groupId,
    expiresAt,
    uploadedAt,
    originalName: originalName,
    category,
    permanent: isPermanent,
    visitorToken,
    creatorIp,
    toR2,
  };

  db.kvPut(`upload:${uploadToken}`, JSON.stringify(record), { expirationTtl: 86400 });

  const expiresAtMs = Date.parse(record.expiresAt);
  const expiresAtSeconds = Math.floor(expiresAtMs / 1000);
  const token = await createToken(process.env.TOKEN_SIGNING_SECRET, record.key, expiresAtSeconds);
  const urls = buildTokenUrls(req, record.key, token);

  const partSize = getEnv("PART_SIZE_BYTES", 8388608);
  res.status(200).json({
    key: record.key,
    groupId: record.groupId,
    uploadToken,
    visitorToken,
    partSize,
    mediaUrl: urls.mediaUrl,
    viewUrl: urls.viewUrl,
    downloadUrl: urls.downloadUrl,
    expiresAt: record.expiresAt,
    expires_in: isPermanent ? 0 : Math.floor(((record.expiresAt ? Date.parse(record.expiresAt) : Date.now()) - Date.now()) / 1000),
    permanent: isPermanent,
    category: record.category,
  });
}

// ── Upload Part ───────────────────────────────────────────────────────────

async function handleUploadPart(req, res) {
  let uploadToken, partNumber;
  let partSourcePath = null; // multer 临时文件路径

  // Support query params (admin page sends token in URL)
  uploadToken = req.query?.uploadToken || req.query?.upload_token || null;
  partNumber = parseInt(req.query?.partNumber || req.query?.part_number) || null;

  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("application/json")) {
    const body = req.body || {};
    uploadToken = uploadToken || body.uploadToken || body.upload_token;
    partNumber = partNumber || parseInt(body.partNumber || body.part_number);
  } else if (contentType.includes("multipart/form-data")) {
    uploadToken = uploadToken || req.body?.uploadToken || req.body?.upload_token;
    partNumber = partNumber || parseInt(req.body?.partNumber || req.body?.part_number);
    if (req.file) {
      partSourcePath = req.file.path; // multer 已存到磁盘
    }
  }

  if (!uploadToken) return res.status(400).json({ error: "Missing uploadToken" });
  if (!Number.isFinite(partNumber) || partNumber < 1) return res.status(400).json({ error: "Invalid partNumber" });

  const raw = db.kvGet(`upload:${uploadToken}`);
  if (!raw) return res.status(404).json({ error: "Upload not found" });
  const record = JSON.parse(raw);

  // 确定分片数据来源
  let partData = null;

  if (partSourcePath) {
    // multer 模式：直接把临时文件 rename 到 parts 目录（同 FS 瞬间完成，消除双重写盘）
    const partDir = path.join(process.env.STORE_DIR || path.join(__dirname, "..", "data", "files"), ".parts", uploadToken);
    await fsp.mkdir(partDir, { recursive: true });
    const partPath = path.join(partDir, `part_${String(partNumber).padStart(5, "0")}`);
    try {
      await fsp.rename(partSourcePath, partPath);
    } catch (_) {
      // rename 可能跨分区失败，fallback: 复制后删除
      await fsp.copyFile(partSourcePath, partPath);
      await fsp.unlink(partSourcePath);
    }
    // 读取分片数据计算 etag
    partData = await fsp.readFile(partPath);
  } else if (req.body && typeof req.body === "object" && !req.file) {
    // JSON body with base64 part data
    const b64 = req.body.part_data || req.body.data;
    if (b64) {
      partData = Buffer.from(b64, "base64");
    }
  }

  if (!partData && Buffer.isBuffer(req.body)) {
    partData = req.body;
  }

  if (!partData) {
    console.error("handleUploadPart: no partData —", {
      hasToken: !!uploadToken, partNumber, hasFile: !!req.file,
      bodyIsBuffer: Buffer.isBuffer(req.body),
      bodyLen: req.body ? (Buffer.isBuffer(req.body) ? req.body.length : JSON.stringify(req.body).length) : 0,
      contentType: req.headers['content-type'] || 'none'
    });
    return res.status(400).json({ error: "Missing part data" });
  }

  // 非 multer 模式：直接写分片文件（异步）
  if (!partSourcePath) {
    const partDir = path.join(process.env.STORE_DIR || path.join(__dirname, "..", "data", "files"), ".parts", uploadToken);
    await fsp.mkdir(partDir, { recursive: true });
    const partPath = path.join(partDir, `part_${String(partNumber).padStart(5, "0")}`);
    await fsp.writeFile(partPath, partData);
  }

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

  if (!fs.existsSync(partDir) || fs.readdirSync(partDir).filter(f => f.startsWith("part_")).length === 0) {
    return res.status(400).json({ error: "No parts uploaded" });
  }

  try {
    // 按 partNumber 排序合并 — 使用流式管道，不全部加载到内存
    const partFiles = fs.readdirSync(partDir)
      .filter(f => f.startsWith("part_"))
      .sort();

    const writeStream = createWriteStream(filePath);
    for (const pf of partFiles) {
      const partReadStream = createReadStream(path.join(partDir, pf));
      await pipeline(partReadStream, writeStream, { end: false });
    }
    writeStream.end();

    // 等待写入完成
    await new Promise((resolve, reject) => {
      writeStream.on("finish", resolve);
      writeStream.on("error", reject);
    });

    // 清理分片目录
    fs.rmSync(partDir, { recursive: true, force: true });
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
    category: record.category || detectCategory(record.originalName),
    permanent: record.permanent || false,
    visitorToken: record.visitorToken || null,
    creatorIp: record.creatorIp || null,
  };

  // 提交配额
  await usageRequest("/commit", { token: uploadToken });
  db.kvDelete(`upload:${uploadToken}`);

  // 清理缓存 — clear all public file caches on file changes
  db.kvDelete("public:files");
  const kvList = db.kvList({ prefix: "public:files:" });
  for (const item of kvList) {
    db.kvDelete(item.name);
  }
  db.kvDelete("stats:cache");

  // 生成短链接（图床同步文件不生成短码，避免出现在公共列表/主页）
  const shortCode = record.toR2 ? null : await ensureShortCode(record.key, meta);
  if (shortCode) meta.shortCode = shortCode;
  else await saveMeta(record.key, meta);

  const expiresAtMs = Date.parse(record.expiresAt);
  const expiresAtSeconds = Math.floor(expiresAtMs / 1000);
  const token = await createToken(process.env.TOKEN_SIGNING_SECRET, record.key, expiresAtSeconds);
  const baseUrl = buildBaseUrl(req);
  const urls = buildTokenUrls(req, record.key, token);

  // ── R2 图床同步：勾选了 toR2 且配置了 R2 时，上传完成后直传 R2（流式，低内存） ──
  let r2Url = null;
  let r2Error = null;
  if (record.toR2 && r2Enabled()) {
    try {
      const ct = guessContentType(record.originalName) || "application/octet-stream";
      const size = fs.statSync(filePath).size;
      const r2Key = makeR2Key(record.originalName);
      await uploadObject(r2Key, createReadStream(filePath), ct, size);
      r2Url = publicUrl(r2Key);
      meta.r2Url = r2Url;
      meta.r2Key = r2Key;
      await saveMeta(record.key, meta);
      invalidateListCache(); // 图床列表缓存失效
    } catch (e) {
      logError("R2 upload failed", e);
      r2Error = String(e.message || e);
    }
  } else if (record.toR2 && !r2Enabled()) {
    r2Error = "R2 未配置 (R2_API_TOKEN/R2_ACCOUNT_ID)";
  }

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
    r2Url,
    r2Error,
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
  const body = req.body || {};
  const maxFileBytes = getEnv("MAX_FILE_BYTES", 3006477107);
  const smallUploadMax = Math.min(25 * 1024 * 1024, maxFileBytes);

  if (!req.file) {
    return res.status(400).json({ error: "Missing file field" });
  }

  const buffer = await fsp.readFile(req.file.path);
  const size = buffer.length;
  const filename = sanitizeFilename(req.file.originalname || "file");
  const fileType = req.file.mimetype || guessContentType(filename);

  // 清理临时文件
  await fsp.unlink(req.file.path);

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
  const isPermanent = body.permanent || false;
  const ttlSeconds = isPermanent ? 0 : getEnv("MEDIA_TTL_SECONDS", 86400);
  const expiresAt = isPermanent ? null : new Date(Date.now() + ttlSeconds * 1000).toISOString();
  const uploadedAt = new Date().toISOString();
  const key = `${groupId}/${filename}`;
  const category = body.category || detectCategory(filename);

  // 写入文件
  await store.put(key, buffer, {
    httpMetadata: { contentType: fileType, contentDisposition: `inline; filename="${filename}"` },
    customMetadata: { expiresAt, uploadedAt, groupId, originalName: filename, size: String(size) },
  });

  await usageRequest("/commit", { token: uploadToken });

  // 清理缓存 — clear all public file caches on file changes
  db.kvDelete("public:files");
  const kvList = db.kvList({ prefix: "public:files:" });
  for (const item of kvList) {
    db.kvDelete(item.name);
  }
  db.kvDelete("stats:cache");

  const meta = {
    key, originalName: filename, size, uploadedAt, expiresAt, groupId, shortCode: null,
    category, permanent: isPermanent,
    visitorToken: generateVisitorToken(), creatorIp: getTrustedIp(req),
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

// ── Upload Status (query already-uploaded parts for resume) ─────────────────

async function handleUploadStatus(req, res) {
  const uploadToken = req.query.uploadToken || req.query.upload_token;

  if (!uploadToken) return res.status(400).json({ error: "Missing uploadToken" });

  const raw = db.kvGet(`upload:${uploadToken}`);
  if (!raw) return res.status(404).json({ error: "Upload not found or expired" });

  const record = JSON.parse(raw);
  const partSize = getEnv("PART_SIZE_BYTES", 8388608);
  const totalParts = Math.ceil(record.size / partSize);

  // Scan .parts directory for already-uploaded parts
  const partDir = path.join(
    process.env.STORE_DIR || path.join(__dirname, "..", "data", "files"),
    ".parts", uploadToken
  );
  const uploadedParts = [];
  if (fs.existsSync(partDir)) {
    const files = fs.readdirSync(partDir).filter(f => f.startsWith("part_"));
    for (const f of files) {
      const pn = parseInt(f.replace("part_", ""), 10);
      if (Number.isFinite(pn)) {
        const stat = fs.statSync(path.join(partDir, f));
        uploadedParts.push({ partNumber: pn, size: stat.size });
      }
    }
    uploadedParts.sort((a, b) => a.partNumber - b.partNumber);
  }

  const uploadedSize = uploadedParts.reduce((s, p) => s + p.size, 0);

  res.json({
    uploadToken,
    key: record.key,
    groupId: record.groupId,
    originalName: record.originalName,
    size: record.size,
    partSize,
    totalParts,
    uploadedParts: uploadedParts.map(p => p.partNumber),
    uploadedSize,
    uploadedPercent: record.size > 0 ? Math.round((uploadedSize / record.size) * 10000) / 100 : 0,
    expiresAt: record.expiresAt,
  });
}

// ── Upload List (admin: list all active uploads) ────────────────────────────

async function handleUploadList(req, res) {
  const kvList = db.kvList({ prefix: "upload:" });
  const partSize = getEnv("PART_SIZE_BYTES", 8388608);
  const storeDir = process.env.STORE_DIR || path.join(__dirname, "..", "data", "files");

  const uploads = kvList.map(item => {
    const record = JSON.parse(item.value);
    const token = item.name.replace("upload:", "");
    const totalParts = Math.ceil(record.size / partSize);

    // Count uploaded parts
    const partDir = path.join(storeDir, ".parts", token);
    let uploadedCount = 0;
    let uploadedSize = 0;
    if (fs.existsSync(partDir)) {
      const files = fs.readdirSync(partDir).filter(f => f.startsWith("part_"));
      for (const f of files) {
        try {
          const stat = fs.statSync(path.join(partDir, f));
          uploadedSize += stat.size;
          uploadedCount++;
        } catch (_) {}
      }
    }

    return {
      uploadToken: token,
      key: record.key,
      groupId: record.groupId,
      originalName: record.originalName,
      size: record.size,
      partSize,
      totalParts,
      uploadedParts: uploadedCount,
      uploadedSize,
      uploadedPercent: record.size > 0 ? Math.round((uploadedSize / record.size) * 10000) / 100 : 0,
      expiresAt: record.expiresAt,
    };
  });

  // Sort by most recently created first (no timestamp, so just return all)
  res.json({ uploads });
}

module.exports = {
  handleUploadStart, handleUploadPart, handleUploadComplete,
  handleUploadAbort, handleUploadShareX,
  handleUploadStatus, handleUploadList,
};
