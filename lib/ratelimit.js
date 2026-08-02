/**
 * 速率限制 — SQLite 替代 KV
 */

const db = require("./db");
const { getTrustedIp } = require("./ip");

const MINUTE = 60;
const DAY = 86400;

function windowKey(prefix, id, windowSec) {
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  return `rl:${prefix}:${id}:w${windowSec}:${bucket}`;
}

async function increment(key, ttl, delta = 1) {
  const existing = db.kvGet(key);
  let current = parseInt(existing) || 0;
  current += delta;
  db.kvPut(key, String(current), { expirationTtl: ttl });
  return current;
}

async function rateLimit(req, endpoint, limitPerMin) {
  // 使用可信 IP: 仅回环来源信任 CF/XFF 转发头, 其余用 socket 对端地址(防伪造)
  const ip = getTrustedIp(req);
  const key = windowKey("ip", `${ip}:${endpoint}`, MINUTE);
  const current = await increment(key, MINUTE * 2);

  if (current > limitPerMin) {
    return {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(MINUTE),
        "X-RateLimit-Limit": String(limitPerMin),
        "X-RateLimit-Remaining": "0",
      },
      body: JSON.stringify({ success: false, error: `Rate limit exceeded. Try again in ${MINUTE}s.`, retryAfter: MINUTE }),
    };
  }
  return null;
}

module.exports = { rateLimit };
