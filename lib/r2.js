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

// 图床列表内存缓存（避免每次实时调 CF R2 API）
const LIST_CACHE_TTL = Number(process.env.R2_LIST_CACHE_TTL || 30000); // 默认 30s
let listCache = { time: 0, data: null, prefix: "" };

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

/** 上传对象到 R2（支持 Buffer 或可读流；传流时建议提供 size 以便设置 Content-Length） */
async function uploadObject(key, body, contentType, size) {
	const path = `/objects/${encodeURIComponent(key)}`;
	const headers = {
		Authorization: `Bearer ${str("R2_API_TOKEN")}`,
		...(contentType ? { "Content-Type": contentType } : {}),
		...(size ? { "Content-Length": String(size) } : {}),
	};
	const res = await fetch(apiBase() + path, { method: "PUT", headers, body, duplex: "half" });
	if (!res.ok) {
		const text = await res.text();
		throw new Error(`R2 PUT ${path} failed: ${res.status} ${text.slice(0, 200)}`);
	}
	return res.json();
}

/** 列出 R2 对象（带 30s 内存缓存，图床文件变更时调用 invalidateListCache 失效） */
async function listObjects(prefix = "content/images/", limit = 1000) {
	const now = Date.now();
	if (listCache.data && listCache.prefix === prefix && now - listCache.time < LIST_CACHE_TTL) {
		return listCache.data;
	}
	const path = `/objects?prefix=${encodeURIComponent(prefix)}&limit=${limit}`;
	const data = await r2Fetch("GET", path);
	const result = (data.result || [])
		.map((o) => ({
			key: o.key,
			size: Number(o.size || 0),
			modified: o.last_modified || "",
		}))
		.sort((a, b) => (a.modified < b.modified ? 1 : -1));
	listCache = { time: now, data: result, prefix };
	return result;
}

/** 图床列表缓存失效（上传/删除图床文件后调用） */
function invalidateListCache() {
	listCache = { time: 0, data: null, prefix: "" };
}

/** 删除 R2 对象 */
async function deleteObject(key) {
	const path = `/objects/${encodeURIComponent(key)}`;
	const res = await fetch(apiBase() + path, {
		method: "DELETE",
		headers: { Authorization: `Bearer ${str("R2_API_TOKEN")}` },
	});
	if (!res.ok) {
		const text = await res.text();
		throw new Error(`R2 DELETE ${path} failed: ${res.status} ${text.slice(0, 200)}`);
	}
	return res.json();
}

/** 生成公开 URL */
function publicUrl(key) {
	const domain = str("R2_PUBLIC_DOMAIN", "img.kkinto.com");
	return `https://${domain}/${key}`;
}

module.exports = { r2Enabled, makeR2Key, uploadObject, listObjects, invalidateListCache, deleteObject, publicUrl, logError };
