/**
 * Visitor token — 匿名所有权追踪
 */

const crypto = require("crypto");
const { getTrustedIp } = require("./ip");
const { requireAdmin } = require("./auth");

function generateVisitorToken() {
  return crypto.randomBytes(32).toString("hex");
}

function getVisitorToken(req) {
  const header = req.headers["x-visitor-token"];
  if (header && header.length >= 16 && header.length <= 128) return header;
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/(?:^|;\s*)visitor_token=([^;]+)/);
  return match?.[1] || null;
}

function getClientIp(req) {
  return getTrustedIp(req);
}

async function checkOwnership(req, stored) {
  // 管理员会话拥有全部文件的所有权(admin 可管理任何文件)
  if (await requireAdmin(req)) return true;

  const token = getVisitorToken(req);
  const ip = getClientIp(req);
  if (stored && stored.visitorToken && token) {
    let match = true;
    if (stored.visitorToken.length !== token.length) match = false;
    else for (let i = 0; i < token.length; i++) {
      if (stored.visitorToken.charCodeAt(i) !== token.charCodeAt(i)) { match = false; break; }
    }
    if (match) return true;
  }
  if (stored && stored.creatorIp && ip === stored.creatorIp) return true;
  return false;
}

module.exports = { generateVisitorToken, getVisitorToken, getClientIp, checkOwnership };
