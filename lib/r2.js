/**
 * lib/r2.js — R2 图床直传同步
 * 使用 Cloudflare REST API（无需 S3 凭证），上传/列出 R2 对象
 * 配置 (.env):
 *   R2_API_TOKEN      Cloudflare API Token (需 R2 对象读写权限)
 *   R2_ACCOUNT_ID     Cloudflare 账户 ID
 *   R2_BUCKET         bucket 名 (默认 firefly-img)
 *   R2_PUBLIC_DOMAIN  公开访问域名 (默认 img.kkinto.com)
 *   R2_SYNC_DEFAULT   上传时默认是否同步到 R2 (true/false, 默认 false)
 */

const { sanitizeFilename, logError } = require("./utils");

// getEnv 只支持数字，字符串配置直接读 process.env
const str = (name, fb) => {
	const v = process.env[name];
	return v === undefined || v === "" ? fb : v;
};
const bool = (name, fb) => {
	const v = process.env[name];
	if (v === undefined || v === "") return fb;
	return v === "true" || v === "1" || v === "yes";
};

function r2Enabled() {
	return !!str("R2_API_TOKEN") && !!str("R2_ACCOUNT_ID");
}

function apiBase() {
	const acct = str("R2_ACCOUNT_ID");
	const bucket = str("R2_BUCKET", "firefly-img");
	return `https://api.cloudflare.com/client/v4/accounts/${acct}/r2/buckets/${bucket}`;
}

async function r2Fetch(method, path, body, contentType) {
	const res = await fetch(apiBase() + path, {
		method,
		headers: {
			Authorization: `Bearer ${str("R2_API_TOKEN")}`,
			...(contentType ? { "Content-Type": contentType } : {}),
		},
		body: body || undefined,
	});
	if (!res.ok) {
		const text = await res.text();
		throw new Error(`R2 ${method} ${path} failed: ${res.status} ${text.slice(0, 200)}`);
	}
	return res.json();
}

/**
 * 生成 R2 对象 key: content/images/YYYYMMDD_HHMMSS_原文件名
 * 时间戳前缀保证文件名唯一、可按时间排序
 */
function makeR2Key(originalName) {
	const d = new Date();
	const pad = (n) => String(n).padStart(2, "0");
	const ts =
		`${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
		`_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
	const safe = sanitizeFilename(originalName)
		.replace(/[^\w.\-]+/g, "_")
		.slice(0, 80);
	return `content/images/${ts}_${safe}`;
}

/** 上传对象到 R2（Buffer 或流） */
async function uploadObject(key, buffer, contentType) {
	const path = `/objects/${encodeURIComponent(key)}`;
	return r2Fetch("PUT", path, buffer, contentType || "application/octet-stream");
}

/** 列出 R2 对象（默认 content/images/ 前缀，按修改时间倒序） */
async function listObjects(prefix = "content/images/", limit = 200) {
	const path = `/objects?prefix=${encodeURIComponent(prefix)}&limit=${limit}`;
	const data = await r2Fetch("GET", path);
	return (data.result || [])
		.map((o) => ({
			key: o.key,
			size: Number(o.size || 0),
			modified: o.last_modified || "",
		}))
		.sort((a, b) => (a.modified < b.modified ? 1 : -1));
}

/** 生成公开 URL */
function publicUrl(key) {
	const domain = str("R2_PUBLIC_DOMAIN", "img.kkinto.com");
	return `https://${domain}/${key}`;
}

module.exports = { r2Enabled, makeR2Key, uploadObject, listObjects, publicUrl, logError };
