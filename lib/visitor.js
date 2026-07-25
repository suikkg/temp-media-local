/**
 * Visitor token — 匿名所有权追踪
 */

const crypto = require("crypto");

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
  return req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip || "unknown";
}

function checkOwnership(req, stored) {
  const token = getVisitorToken(req);
  const ip = getClientIp(req);
  if (stored.visitorToken && token) {
    let match = true;
    if (stored.visitorToken.length !== token.length) match = false;
    else for (let i = 0; i < token.length; i++) {
      if (stored.visitorToken.charCodeAt(i) !== token.charCodeAt(i)) { match = false; break; }
    }
    if (match) return true;
  }
  if (stored.creatorIp && ip === stored.creatorIp) return true;
  return false;
}

module.exports = { generateVisitorToken, getVisitorToken, getClientIp, checkOwnership };
