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
const { loginPage, publicHomePage, adminPage, statsPage, r2Page } = require("./templates/pages");

// Handlers
const { handleLogin, handleLogout } = require("./handlers/auth");
const { handleStatus, handleStats, handleQuota } = require("./handlers/admin");
const {
  handleUploadStart, handleUploadPart, handleUploadComplete,
  handleUploadAbort, handleUploadShareX,
  handleUploadStatus, handleUploadList,
} = require("./handlers/upload");
const { handleMedia, handleView, handleDirectDownload, handleSharePage, handleShortPreview } = require("./handlers/media");
const {
  handleFilesList, handleFilesDelete, handleFilesExtend, handleFilesPermanent, handleFilesShorten,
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

// 关闭框架指纹头
app.disable("x-powered-by");

// 确保上传临时目录存在
const uploadTmpDir = path.join(__dirname, "data", "uploads");
fs.mkdirSync(uploadTmpDir, { recursive: true });

// Multer 配置
const upload = multer({ dest: uploadTmpDir, limits: { fileSize: 80 * 1024 * 1024 } }); // 80MB max per part

// 确保 TOKEN_SIGNING_SECRET
if (!process.env.TOKEN_SIGNING_SECRET || process.env.TOKEN_SIGNING_SECRET === "change-me-to-a-random-string") {
  process.env.TOKEN_SIGNING_SECRET = crypto.randomBytes(32).toString("hex");
  console.log("⚠️  未设置 TOKEN_SIGNING_SECRET，已自动生成随机值");
}

// ── Middleware ──────────────────────────────────────────────────────────────

app.use(express.json({ limit: "100mb" }));

// Skip urlencoded for admin upload routes — they send raw Blob body
// (urlencoded would eat the binary data, interpreting it as form fields)
app.use((req, res, next) => {
  if (req.path.startsWith("/api/uploads")) return next();
  express.urlencoded({ extended: true, limit: "100mb" })(req, res, next);
});

// Admin upload routes need raw body parsing (chunks sent as raw Blob)
// Runs AFTER json but INSTEAD OF urlencoded for /api/uploads/*
app.use("/api/uploads", express.raw({ type: () => true, limit: "100mb" }));

// Trust proxy (for Cloudflare Tunnel)
app.set("trust proxy", true);

// CORS for media routes (默认同源; 配置 CORS_ORIGIN=逗号分隔白名单后仅放行白名单来源)
const corsOrigins = (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  if (req.path.startsWith("/media/")) {
    if (corsOrigins.length) {
      const origin = req.headers.origin;
      if (origin && corsOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Range,Content-Type");
      }
    }
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

// Rate-limiting helper for public uploads (P3: 收紧匿名上传频率)
const RATE_LIMITS = {
  "upload:init": 15,
  "upload:part": 300,
  "upload:confirm": 15,
  "upload:abort": 15,
  "sharex:upload": 10,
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
app.get("/", async (req, res) => {
  try {
    const { listPublicFiles } = require("./handlers/files");
    const items = await listPublicFiles(req);
    res.send(publicHomePage(items));
  } catch (_) {
    res.send(publicHomePage());
  }
});
app.get("/admin", adminPageRoute((req, res) => res.send(adminPage())));
app.get("/admin/stats", adminPageRoute((req, res) => res.send(statsPage())));
app.get("/admin/r2", adminPageRoute((req, res) => res.send(r2Page())));

// 认证
app.post("/login", handleLogin);
app.post("/logout", handleLogout);

// 管理接口
app.get("/api/status", withAdmin(handleStatus));
app.get("/api/stats", withAdmin(handleStats));
app.get("/api/quota", withAdmin(handleQuota));

// ── R2 图床文件列表 ──
app.get("/api/r2-files", async (req, res) => {
  const { r2Enabled, listObjects, publicUrl } = require("./lib/r2");
  if (!r2Enabled()) return res.json({ files: [], enabled: false });
  try {
    const objs = await listObjects("content/images/", 1000);
    const files = objs.map((o) => ({
      key: o.key,
      url: publicUrl(o.key),
      size: o.size,
      modified: o.modified,
    }));
    return res.json({ files, enabled: true });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
});

// ── R2 图床文件删除（需登录） ──
app.delete("/api/r2-files/delete", withAdmin(async (req, res) => {
  const { deleteObject, invalidateListCache } = require("./lib/r2");
  const { key } = req.body || {};
  if (!key || typeof key !== "string") return res.status(400).json({ error: "Missing key" });
  // 仅允许删除图床目录内的对象
  if (!key.startsWith("content/images/")) return res.status(400).json({ error: "Invalid key" });
  try {
    await deleteObject(key);
    invalidateListCache();
    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}));

// Admin upload (no rate limit) - raw body for parts, no multer needed
app.post("/api/uploads/start", withAdmin(handleUploadStart));
app.post("/api/uploads/part", withAdmin(handleUploadPart));
app.post("/api/uploads/complete", withAdmin(handleUploadComplete));
app.get("/api/uploads/status", withAdmin(handleUploadStatus));
app.get("/api/uploads/list", withAdmin(handleUploadList));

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
app.post("/api/files/permanent", withAdmin(handleFilesPermanent));
app.post("/api/files/shorten", withAdmin(handleFilesShorten));
app.get("/api/public-files", handlePublicFiles);

// 文件级密码 & max-downloads
// 新路由: key 通过 body 传递(兼容含斜杠的 key); 旧 :key 路由保留兼容
app.post("/api/files/password", (req, res) => handleFilePassword(req, res));
app.delete("/api/files/password", (req, res) => handleFileRemovePassword(req, res));
app.post("/api/files/verify-password", (req, res) => handleFileVerifyPassword(req, res));
app.post("/api/files/max-downloads", (req, res) => handleFileMaxDownloads(req, res));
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

// ── Scheduled cleanup (需管理员认证; 原为无认证内部端点) ─────────────────

// 每小时的清理端点 (也可通过 curl 触发)
app.post("/api/internal/cleanup", withAdmin(async (req, res) => {
  try {
    await handleCleanup();
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}));

// 404
app.use((req, res) => {
  res.status(404).send("Not found");
});

// ── Start ───────────────────────────────────────────────────────────────────

// Export for testing
module.exports = app;

// Only start listening when run directly (not when required by tests)
if (require.main === module) {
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
}
