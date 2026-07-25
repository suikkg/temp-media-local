/**
 * temp-media-local — 自托管临时文件分享服务
 *
 * 用法:
 *   1. cp .env.example .env  (编辑配置)
 *   2. npm install
 *   3. npm start
 *
 * Cloudflare Tunnel:
 *   cloudflared tunnel --url http://localhost:8787
 */

require("dotenv").config();

const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const { htmlResponse, textResponse } = require("./lib/utils");
const { withAdmin, adminPageRoute, sendJson } = require("./lib/middleware");
const { loginPage, publicHomePage, adminPage, statsPage } = require("./templates/pages");

// Handlers
const { handleLogin, handleLogout } = require("./handlers/auth");
const { handleStatus, handleStats, handleQuota } = require("./handlers/admin");
const {
  handleUploadStart, handleUploadPart, handleUploadComplete,
  handleUploadAbort, handleUploadShareX,
} = require("./handlers/upload");
const { handleMedia, handleView, handleDirectDownload, handleSharePage, handleShortPreview } = require("./handlers/media");
const {
  handleFilesList, handleFilesDelete, handleFilesExtend, handleFilesShorten,
  handlePublicFiles, handleFilePassword, handleFileRemovePassword,
  handleFileVerifyPassword, handleFileMaxDownloads,
} = require("./handlers/files");
const {
  handleCreate: handleCollectionCreate,
  handleStatus: handleCollectionStatus,
  handleReady: handleCollectionReady,
  handleDelete: handleCollectionDelete,
  handleSetPassword: handleCollectionSetPassword,
  handleRemovePassword: handleCollectionRemovePassword,
  handleVerifyPassword: handleCollectionVerifyPassword,
  handleSetExpiry: handleCollectionSetExpiry,
  handleSetMaxDownloads: handleCollectionSetMaxDownloads,
  handleCollectionPage,
  handleCollectionJson,
} = require("./handlers/collections");
const { handleCleanup } = require("./handlers/cleanup");
const { rateLimit } = require("./lib/ratelimit");

// ── Setup ──────────────────────────────────────────────────────────────────

const app = express();
const PORT = process.env.PORT || 8787;

// 确保上传临时目录存在
const uploadTmpDir = path.join(__dirname, "data", "uploads");
fs.mkdirSync(uploadTmpDir, { recursive: true });

// Multer 配置
const upload = multer({ dest: uploadTmpDir, limits: { fileSize: 30 * 1024 * 1024 } }); // 30MB max per part

// 确保 TOKEN_SIGNING_SECRET
if (!process.env.TOKEN_SIGNING_SECRET || process.env.TOKEN_SIGNING_SECRET === "change-me-to-a-random-string") {
  process.env.TOKEN_SIGNING_SECRET = crypto.randomBytes(32).toString("hex");
  console.log("⚠️  未设置 TOKEN_SIGNING_SECRET，已自动生成随机值");
}

// ── Middleware ──────────────────────────────────────────────────────────────

app.use(express.json({ limit: "35mb" }));
app.use(express.urlencoded({ extended: true, limit: "35mb" }));
app.use(express.raw({ type: "application/octet-stream", limit: "35mb" }));

// Trust proxy (for Cloudflare Tunnel)
app.set("trust proxy", true);

// CORS for media routes
app.use((req, res, next) => {
  if (req.path.startsWith("/media/")) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Range,Content-Type");
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

// Rate-limiting helper for public uploads
const RATE_LIMITS = {
  "upload:init": 30,
  "upload:part": 120,
  "upload:confirm": 30,
  "upload:abort": 30,
  "sharex:upload": 20,
  "file:password": 5,
  "file:verify-pw": 5,
  "file:max-dl": 5,
  "collection:create": 10,
  "collection:ready": 30,
  "collection:password": 10,
  "collection:verify-pw": 5,
  "collection:expiry": 10,
  "collection:max-dl": 10,
};

function publicUpload(handler, endpoint) {
  return async (req, res) => {
    const limit = RATE_LIMITS[endpoint] || 30;
    const rl = await rateLimit(req, endpoint, limit);
    if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);
    return handler(req, res);
  };
}

// ── Routes ──────────────────────────────────────────────────────────────────

// 页面
app.get("/login", (req, res) => res.send(loginPage()));
app.get("/", (req, res) => res.send(publicHomePage()));
app.get("/admin", adminPageRoute((req, res) => res.send(adminPage())));
app.get("/admin/stats", adminPageRoute((req, res) => res.send(statsPage())));

// 认证
app.post("/login", handleLogin);
app.post("/logout", handleLogout);

// 管理接口
app.get("/api/status", withAdmin(handleStatus));
app.get("/api/stats", withAdmin(handleStats));
app.get("/api/quota", handleQuota);

// Admin upload (no rate limit)
app.post("/api/uploads/start", withAdmin(handleUploadStart));
app.post("/api/uploads/part", withAdmin(handleUploadPart));
app.post("/api/uploads/complete", withAdmin(handleUploadComplete));

// Public upload (rate-limited)
app.post("/api/upload/init", publicUpload(handleUploadStart, "upload:init"));
app.post("/api/upload/part", upload.single("file"), publicUpload(handleUploadPart, "upload:part"));
app.post("/api/upload/complete", publicUpload(handleUploadComplete, "upload:confirm"));
app.post("/api/upload/abort", publicUpload(handleUploadAbort, "upload:abort"));
app.post("/api/sharex/upload", upload.single("file"), publicUpload(handleUploadShareX, "sharex:upload"));

// 文件管理
app.get("/api/files", withAdmin(handleFilesList));
app.post("/api/files/delete", withAdmin(handleFilesDelete));
app.post("/api/files/extend", withAdmin(handleFilesExtend));
app.post("/api/files/shorten", withAdmin(handleFilesShorten));
app.get("/api/public-files", handlePublicFiles);

// 文件级密码 & max-downloads
app.post("/api/files/:key/password", (req, res) => handleFilePassword(req, res));
app.delete("/api/files/:key/password", (req, res) => handleFileRemovePassword(req, res));
app.post("/api/files/:key/verify-password", (req, res) => handleFileVerifyPassword(req, res));
app.post("/api/files/:key/max-downloads", (req, res) => handleFileMaxDownloads(req, res));

// 集合
app.post("/api/collections", (req, res) => handleCollectionCreate(req, res));
app.get("/api/collection/:id/status", (req, res) => handleCollectionStatus(req, res, req.params.id));
app.post("/api/collection/:id/ready", (req, res) => handleCollectionReady(req, res, req.params.id));
app.delete("/api/collection/:id", (req, res) => handleCollectionDelete(req, res, req.params.id));
app.post("/api/collection/:id/password", (req, res) => handleCollectionSetPassword(req, res, req.params.id));
app.delete("/api/collection/:id/password", (req, res) => handleCollectionRemovePassword(req, res, req.params.id));
app.post("/api/collection/:id/verify-password", (req, res) => handleCollectionVerifyPassword(req, res, req.params.id));
app.post("/api/collection/:id/expiry", (req, res) => handleCollectionSetExpiry(req, res, req.params.id));
app.post("/api/collection/:id/max-downloads", (req, res) => handleCollectionSetMaxDownloads(req, res, req.params.id));

// 集合公开页面
app.get("/c/:id.json", (req, res) => handleCollectionJson(req, res, req.params.id));
app.get("/c/:id", (req, res) => handleCollectionPage(req, res, req.params.id));

// 媒体 / 分享
app.get("/share/:code", (req, res) => {
  req.path = "/share/" + req.params.code;
  return handleSharePage(req, res);
});
app.get("/s/:code", (req, res) => {
  req.path = "/s/" + req.params.code;
  return handleShortPreview(req, res);
});
app.get("/d/:code", (req, res) => {
  req.path = "/d/" + req.params.code;
  return handleDirectDownload(req, res);
});
app.get("/media/*", (req, res) => {
  req.path = "/media/" + req.params[0];
  return handleMedia(req, res);
});
app.get("/view/*", (req, res) => {
  req.path = "/view/" + req.params[0];
  return handleView(req, res);
});

// OPTIONS for media routes
app.options("/media/*", (req, res) => res.status(204).end());

// 404
app.use((req, res) => {
  res.status(404).send("Not found");
});

// ── Scheduled cleanup (can be triggered via cron or endpoint) ────────────────

// 每小时的清理端点 (也可通过 curl 触发)
app.post("/api/internal/cleanup", async (req, res) => {
  try {
    await handleCleanup();
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Start ───────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`🚀 temp-media-local 已启动: http://localhost:${PORT}`);
  console.log(`   管理面板: http://localhost:${PORT}/admin`);
  console.log(`   存储目录: ${process.env.STORE_DIR || path.join(__dirname, "data", "files")}`);

  // 启动时清理过期数据
  setTimeout(async () => {
    try {
      await handleCleanup();
      console.log("✅ 启动清理完成");
    } catch (e) {
      console.error("启动清理失败:", e.message);
    }
  }, 2000);
});
