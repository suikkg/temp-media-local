/**
 * 认证 — session 管理
 */

const { COOKIE_NAME } = require("./utils");
const db = require("./db");

function getCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  const parts = header.split(";");
  for (const part of parts) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

function setCookie(res, name, value, options = {}) {
  const bits = [`${name}=${value}`];
  if (options.maxAge) bits.push(`Max-Age=${options.maxAge}`);
  if (options.httpOnly) bits.push("HttpOnly");
  if (options.secure) bits.push("Secure");
  if (options.sameSite) bits.push(`SameSite=${options.sameSite}`);
  if (options.path) bits.push(`Path=${options.path}`);
  res.setHeader("Set-Cookie", bits.join("; "));
}

async function requireAdmin(req) {
  const token = getCookie(req, COOKIE_NAME);
  if (!token) return null;
  const session = db.kvGet(`session:${token}`);
  return session ? token : null;
}

module.exports = { getCookie, setCookie, requireAdmin };
