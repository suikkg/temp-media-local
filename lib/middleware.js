/**
 * 中间件
 */

const { requireAdmin } = require("./auth");
const { errorResponse, htmlResponse } = require("./utils");
const db = require("./db");

function withAdmin(handler, redirectToLogin = false) {
  return async (req, res) => {
    const session = await requireAdmin(req);
    if (!session) {
      if (redirectToLogin) {
        res.redirect(302, "/login");
        return;
      }
      return sendJson(res, errorResponse(401, "Unauthorized"));
    }
    return handler(req, res);
  };
}

function adminPageRoute(handler) {
  return async (req, res) => {
    const session = await requireAdmin(req);
    if (!session) {
      res.redirect(302, "/login");
      return;
    }
    return handler(req, res);
  };
}

async function checkLoginRateLimit(ip) {
  const key = `loginrl:${ip}`;
  const count = Number(db.kvGet(key)) || 0;
  if (count >= 5) return false;
  db.kvPut(key, String(count + 1), { expirationTtl: 60 });
  return true;
}

function sendJson(res, resp) {
  if (resp.headers) {
    for (const [k, v] of Object.entries(resp.headers)) {
      res.setHeader(k, v);
    }
  }
  res.status(resp.status || 200).json(resp.body ? JSON.parse(resp.body) : {});
}

module.exports = { withAdmin, adminPageRoute, checkLoginRateLimit, sendJson };
