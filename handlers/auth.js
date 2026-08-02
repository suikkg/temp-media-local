/**
 * 认证相关 handler
 */

const { COOKIE_NAME, randomId } = require("../lib/utils");
const { getCookie, setCookie } = require("../lib/auth");
const { checkLoginRateLimit } = require("../lib/middleware");
const { loginPage } = require("../templates/pages");
const db = require("../lib/db");
const { getTrustedIp } = require("../lib/ip");

async function handleLogin(req, res) {
  const { username, password } = req.body || {};

  // 使用可信 IP, 防止伪造 X-Forwarded-For 绕过登录限速
  const ip = getTrustedIp(req);
  const allowed = await checkLoginRateLimit(ip);
  if (!allowed) {
    return res.status(429).json({ error: "Too many login attempts, try again later" });
  }

  if (username !== process.env.ADMIN_USERNAME || password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).send(loginPage("Invalid credentials"));
  }

  const token = randomId();
  const sessionTtl = Number(process.env.SESSION_TTL_SECONDS) || 604800;
  db.kvPut(`session:${token}`, "1", { expirationTtl: sessionTtl });

  setCookie(res, COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV !== 'test',
    sameSite: process.env.NODE_ENV === 'test' ? 'Lax' : 'Strict',
    path: "/",
    maxAge: sessionTtl,
  });
  res.redirect(302, "/admin");
}

async function handleLogout(req, res) {
  const token = getCookie(req, COOKIE_NAME);
  if (token) db.kvDelete(`session:${token}`);

  setCookie(res, COOKIE_NAME, "", {
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
    path: "/",
    maxAge: 0,
  });
  res.redirect(302, "/login");
}

module.exports = { handleLogin, handleLogout };
