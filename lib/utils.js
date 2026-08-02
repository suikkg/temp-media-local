/**
 * 工具函数 — 适配 Node.js 环境
 */

const crypto = require("crypto");

const COOKIE_NAME = "kkinto_session";
const PART_SIZE_BYTES = Number(process.env.PART_SIZE_BYTES) || 8 * 1024 * 1024;
const SHORT_CODE_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const SHORT_CODE_LENGTH = 6;

// ── Response helpers ────────────────────────────────────────────────────

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store, must-revalidate", ...extraHeaders },
    body: JSON.stringify(data),
  };
}

function errorResponse(status, message) {
  return jsonResponse({ error: message }, status);
}

function textResponse(text, status = 200, extraHeaders = {}) {
  return {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store, must-revalidate", ...extraHeaders },
    body: text,
  };
}

function htmlResponse(html, status = 200) {
  return {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, must-revalidate" },
    body: html,
  };
}

// Send a response object via Express `res`
function sendResponse(res, response) {
  const headers = new Headers(response.headers || {});
  for (const [k, v] of headers) {
    res.setHeader(k, v);
  }
  res.status(response.status);
  if (response.body) {
    if (response.body.pipe && typeof response.body.pipe === "function") {
      response.body.pipe(res);
    } else {
      res.send(response.body);
    }
  } else {
    res.end();
  }
}

// ── String helpers ──────────────────────────────────────────────────────

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeaderValue(value) {
  return String(value || "").replace(/[\r\n"]/g, "_");
}

function sanitizeFilename(name) {
  const base = name.split("/").pop() || "file";
  return base.replace(/[^A-Za-z0-9._-]/g, "_");
}

// ── URL helpers ─────────────────────────────────────────────────────────

function buildBaseUrl(req) {
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
  return `${proto}://${req.get("host")}`;
}

function buildTokenUrls(req, key, token) {
  const baseUrl = buildBaseUrl(req);
  const encodedKey = encodeURIComponent(key);
  const encodedToken = encodeURIComponent(token);
  return {
    mediaUrl: `${baseUrl}/media/${encodedKey}?token=${encodedToken}`,
    viewUrl: `${baseUrl}/view/${encodedKey}?token=${encodedToken}`,
    downloadUrl: `${baseUrl}/media/${encodedKey}?token=${encodedToken}&download=1`,
  };
}

// ── Token / crypto ─────────────────────────────────────────────────────

function randomId() {
  return crypto.randomBytes(16).toString("hex");
}

function randomShortCode() {
  // 使用密码学安全随机数(randomInt), 替代 Math.random(可预测, CWE-338)
  let code = "";
  for (let i = 0; i < SHORT_CODE_LENGTH; i++) {
    code += SHORT_CODE_ALPHABET[crypto.randomInt(0, SHORT_CODE_ALPHABET.length)];
  }
  return code;
}

function base64UrlEncode(buf) {
  return Buffer.from(buf).toString("base64url");
}

function base64UrlDecodeToBytes(str) {
  return Buffer.from(str, "base64url");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

async function hmacSign(secret, message) {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(message);
  return hmac.digest("base64url");
}

async function createToken(secret, key, expiresAtSeconds) {
  const payload = JSON.stringify({ k: key, exp: expiresAtSeconds, g: key.split("/")[0] });
  const payloadB64 = base64UrlEncode(payload);
  const signature = await hmacSign(secret, payload);
  return `${payloadB64}.${signature}`;
}

async function verifyToken(secret, token, key) {
  try {
    const [payloadB64, signature] = token.split(".");
    if (!payloadB64 || !signature) return null;
    const payloadBytes = base64UrlDecodeToBytes(payloadB64);
    const payload = new TextDecoder().decode(payloadBytes);
    const expectedSig = await hmacSign(secret, payload);
    if (!timingSafeEqual(signature, expectedSig)) return null;
    const data = JSON.parse(payload);
    if (!data || typeof data.exp !== "number" || Date.now() / 1000 > data.exp) return null;
    if (data.k === key) return data;
    if (data.g && key.startsWith(data.g + "/")) return data;
    return null;
  } catch (_) {
    return null;
  }
}

// ── Formatting ──────────────────────────────────────────────────────────

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "未知";
  if (bytes === 0) return "0 B";
  const k = 1000;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
}

function formatRemainingSeconds(seconds) {
  if (!Number.isFinite(seconds)) return "未知";
  if (seconds <= 0) return "已过期";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}天${hours}小时`;
  if (hours > 0) return `${hours}小时${minutes}分钟`;
  return `${minutes}分钟`;
}

// ── Misc ────────────────────────────────────────────────────────────────

function guessContentType(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
  if (lower.endsWith(".ts")) return "video/mp2t";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".avi")) return "video/x-msvideo";
  if (lower.endsWith(".mkv")) return "video/x-matroska";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".bmp")) return "image/bmp";
  if (lower.endsWith(".ico")) return "image/x-icon";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".ogg") || lower.endsWith(".oga")) return "audio/ogg";
  if (lower.endsWith(".flac")) return "audio/flac";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return "application/octet-stream";
}

// ── Category detection ─────────────────────────────────────────────────

const CATEGORY_RULES = [
  { cat: "video",    exts: ["mp4","webm","mkv","mov","avi","ts","m3u8","m4v","wmv","flv"] },
  { cat: "image",    exts: ["jpg","jpeg","png","gif","webp","svg","bmp","ico","tiff","heic"] },
  { cat: "audio",    exts: ["mp3","wav","ogg","flac","m4a","aac","wma","opus"] },
  { cat: "archive",  exts: ["zip","rar","7z","tar","gz","xz","bz2","lz","zst"] },
  { cat: "script",   exts: ["js","py","sh","bash","rb","php","go","rs","ts","jsx","tsx","css","scss","json","yaml","yml","toml","xml","sql","lua","pl","swift","kt","java","c","cpp","h","hpp","cs","r","m","mm"] },
  { cat: "document", exts: ["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","md","csv","rtf","odt","ods","odp","epub"] },
];

function detectCategory(filename) {
  const lower = filename.toLowerCase();
  const ext = lower.split(".").pop() || "";
  for (const rule of CATEGORY_RULES) {
    if (rule.exts.includes(ext)) return rule.cat;
  }
  return "other";
}

const CATEGORY_LABELS = {
  video:    "🎬 视频",
  image:    "🖼️ 图片",
  audio:    "🎵 音频",
  archive:  "📦 压缩包",
  script:   "📜 脚本/代码",
  document: "📄 文档",
  other:    "📎 其他",
};

const CATEGORY_ICONS = {
  video: "🎬", image: "🖼️", audio: "🎵", archive: "📦",
  script: "📜", document: "📄", other: "📎",
};

function parseRangeHeader(rangeHeader, size) {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=")) return null;
  const range = rangeHeader.replace(/bytes=/, "").split("-");
  let start = range[0] ? Number(range[0]) : NaN;
  let end = range[1] ? Number(range[1]) : NaN;
  if (Number.isNaN(start)) {
    if (Number.isNaN(end)) return null;
    start = Math.max(size - end, 0);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }
  if (start < 0 || end < start || start >= size) return null;
  return { start, end };
}

function rewriteM3U8(content, token) {
  const lines = content.split(/\r?\n/);
  const encodedToken = encodeURIComponent(token);
  const output = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || /^https?:\/\//i.test(trimmed)) {
      output.push(line);
      continue;
    }
    const sep = trimmed.includes("?") ? "&" : "?";
    output.push(trimmed + sep + "token=" + encodedToken);
  }
  return output.join("\n");
}

function parseJson(raw) {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (_) { return null; }
}

function getEnv(name, fallback) {
  const raw = process.env[name];
  const value = raw === undefined ? fallback : Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function logError(message, error) {
  console.error(JSON.stringify({ message, error: error?.message || String(error) }));
}

// ── 兼容旧的 usageRequest / usageGet ──────────────────────────────────────

const quota = require("./quota");

async function usageRequest(path, body) {
  let result;
  if (path === "/reserve") {
    const maxTotalBytes = body.maxTotalBytes || getEnv("MAX_TOTAL_BYTES", 5368709120);
    result = quota.reserve(body.token, body.size, maxTotalBytes);
  } else if (path === "/commit") {
    result = quota.commit(body.token);
  } else if (path === "/release") {
    result = quota.release(body.token);
  } else if (path === "/adjust") {
    result = quota.adjust(body.delta);
  } else if (path === "/sync-used") {
    result = quota.syncUsed(body.usedBytes);
  } else if (path === "/sync-reserved") {
    result = quota.syncReserved(body.reserved || {});
  } else {
    return { ok: false, status: 404, error: "Unknown path" };
  }
  if (!result.ok) return { ok: false, status: result.status || 500, error: result.error };
  return { ok: true, status: 200, json: async () => ({ ok: true }) };
}

async function usageGet(path) {
  if (path === "/status") {
    return { ok: true, status: 200, json: async () => quota.status() };
  }
  return { ok: false, status: 404 };
}

module.exports = {
  COOKIE_NAME,
  PART_SIZE_BYTES,
  SHORT_CODE_ALPHABET,
  SHORT_CODE_LENGTH,
  jsonResponse,
  errorResponse,
  textResponse,
  htmlResponse,
  sendResponse,
  escapeHtml,
  sanitizeHeaderValue,
  sanitizeFilename,
  buildBaseUrl,
  buildTokenUrls,
  randomId,
  randomShortCode,
  base64UrlEncode,
  base64UrlDecodeToBytes,
  timingSafeEqual,
  hmacSign,
  createToken,
  verifyToken,
  formatBytes,
  formatRemainingSeconds,
  guessContentType,
  parseRangeHeader,
  rewriteM3U8,
  parseJson,
  getEnv,
  logError,
  usageRequest,
  usageGet,
  detectCategory,
  CATEGORY_LABELS,
  CATEGORY_ICONS,
  env: process.env,
};
