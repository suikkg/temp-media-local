/**
 * 文件级密码 / 下载限制 — 集中工具
 *
 * 背景: 原实现散落在 handlers/files.js, 且下载链路(media.js)从不读取
 *       file:extra, 导致"设了密码的文件照样免密下载"。
 * 本模块统一提供:
 *   - file:extra 的读写
 *   - PBKDF2 密码哈希/校验
 *   - 访问授权 grant: verify-password 成功后签发一次性授权,
 *     下载/分享路径凭 grant 放行(文件有密码时必须已授权)
 */

const crypto = require("crypto");
const db = require("./db");

function extraKey(key) {
  return `file:extra:${key}`;
}

async function getFileExtra(key) {
  const raw = db.kvGet(extraKey(key));
  let extra = {};
  if (raw) {
    try {
      extra = JSON.parse(raw);
    } catch (_) {
      extra = {};
    }
  }
  // 合并 meta 中的 owner 信息(visitorToken/creatorIp 在上传时写入 files.extra)
  try {
    const meta = await require("./meta").readMeta(key);
    const m = (meta && meta.extra) || meta || {};
    if (m.visitorToken) extra.visitorToken = m.visitorToken;
    if (m.creatorIp) extra.creatorIp = m.creatorIp;
  } catch (_) {
    /* ignore */
  }
  return extra;
}

async function saveFileExtra(key, extra) {
  db.kvPut(extraKey(key), JSON.stringify(extra), { expirationTtl: 90 * 86400 });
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

// ── 访问授权 grant ────────────────────────────────────────────────────────

const GRANT_COOKIE = "file_grant";
const GRANT_TTL_SECONDS = 3600; // 授权有效期 1 小时

/** verify-password 成功后签发 grant token */
function createGrant(key) {
  const token = crypto.randomBytes(24).toString("hex");
  db.kvPut(`grant:${token}`, key, { expirationTtl: GRANT_TTL_SECONDS });
  return token;
}

/** 生成 Set-Cookie 头 */
function grantCookieHeader(token) {
  return `${GRANT_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${GRANT_TTL_SECONDS}`;
}

/** 校验请求是否持有指定 key 的有效授权 */
function checkGrant(req, key) {
  const header = req.headers.cookie || "";
  const m = header.match(new RegExp(`(?:^|;\\s*)${GRANT_COOKIE}=([^;]+)`));
  if (!m) return false;
  const stored = db.kvGet(`grant:${m[1]}`);
  return !!stored && stored === key;
}

module.exports = {
  getFileExtra,
  saveFileExtra,
  hashPassword,
  verifyPasswordHash,
  createGrant,
  grantCookieHeader,
  checkGrant,
  GRANT_COOKIE,
};
