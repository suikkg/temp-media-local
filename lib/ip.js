/**
 * 可信客户端 IP 提取
 *
 * 背景: server.js 里 app.set("trust proxy", true) 使 req.ip 直接取自
 *       X-Forwarded-For 首值; 而 XFF / Cf-Connecting-Ip 均为客户端可控头,
 *       攻击者每请求伪造一个 IP 即可无限绕过所有基于 IP 的限速。
 *
 * 策略:
 *   - 仅当 TCP 对端为本机回环地址(即请求经 cloudflared 隧道或本机进程转发,
 *     此时转发头由隧道进程写入 / Cloudflare 边缘覆盖, 可信)时, 才信任
 *     Cf-Connecting-Ip / X-Forwarded-For;
 *   - 其余来源(内网/外网直连 8787)一律使用 socket 对端地址, 忽略一切转发头。
 *
 * 已知限制: 本机用户直接 curl localhost 并伪造头时仍可被信任(回环来源),
 *           但本机用户本就可访问全部资源, 不在威胁模型内。
 */

const net = require("net");

function isLoopback(addr) {
  if (!addr) return false;
  const a = String(addr);
  return a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
}

function getTrustedIp(req) {
  const socketAddr = req.socket && req.socket.remoteAddress;
  if (isLoopback(socketAddr)) {
    const cfIp = req.headers["cf-connecting-ip"];
    if (cfIp && typeof cfIp === "string" && net.isIP(cfIp.trim())) return cfIp.trim();
    const xff = req.headers["x-forwarded-for"];
    if (xff && typeof xff === "string") {
      const first = xff.split(",")[0].trim();
      if (net.isIP(first)) return first;
    }
  }
  return socketAddr || "unknown";
}

module.exports = { getTrustedIp, isLoopback };
