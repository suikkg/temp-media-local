/**
 * 本地文件存储 — 替代 Cloudflare R2
 */

const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const { createReadStream, createWriteStream } = require("fs");

let _storeDir = null;

function getStoreDir() {
  if (_storeDir) return _storeDir;
  _storeDir = process.env.STORE_DIR || path.join(__dirname, "..", "data", "files");
  fs.mkdirSync(_storeDir, { recursive: true });
  return _storeDir;
}

function filePath(key) {
  // key 如 "groupId/filename" — 按 groupId 分目录
  const safe = key.replace(/\.\./g, "").replace(/[^A-Za-z0-9._\-\/]/g, "_");
  return path.join(getStoreDir(), safe);
}

/** 写入文件 (Buffer 或 ReadableStream) */
async function put(key, body, metadata = {}) {
  const fp = filePath(key);
  const dir = path.dirname(fp);
  fs.mkdirSync(dir, { recursive: true });

  if (Buffer.isBuffer(body)) {
    fs.writeFileSync(fp, body);
  } else if (body && typeof body.pipe === "function") {
    // Readable stream
    const ws = createWriteStream(fp);
    await pipeline(body, ws);
  } else if (body && typeof body.arrayBuffer === "function") {
    // Fetch Response body-like
    const buf = Buffer.from(await body.arrayBuffer());
    fs.writeFileSync(fp, buf);
  } else if (typeof body === "string") {
    fs.writeFileSync(fp, body);
  } else {
    throw new Error("Unsupported body type");
  }

  // 写入元数据文件
  if (metadata && Object.keys(metadata).length > 0) {
    const metaPath = fp + ".meta.json";
    fs.writeFileSync(metaPath, JSON.stringify(metadata));
  }

  return { key, size: fs.statSync(fp).size };
}

/** 读取文件 */
function get(key) {
  const fp = filePath(key);
  if (!fs.existsSync(fp)) return null;
  const stat = fs.statSync(fp);
  const metaPath = fp + ".meta.json";
  const metadata = fs.existsSync(metaPath)
    ? JSON.parse(fs.readFileSync(metaPath, "utf-8"))
    : {};

  return {
    key,
    size: stat.size,
    httpMetadata: metadata.httpMetadata || {},
    customMetadata: metadata.customMetadata || {},
    body: createReadStream(fp),
    // 兼容旧的 arrayBuffer/bytes 调用
    arrayBuffer: async () => {
      const buf = fs.readFileSync(fp);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
    text: async () => fs.readFileSync(fp, "utf-8"),
    writeHttpMetadata: (headers) => {
      const ct = metadata.httpMetadata?.contentType;
      if (ct) headers.set("Content-Type", ct);
      const cd = metadata.httpMetadata?.contentDisposition;
      if (cd) headers.set("Content-Disposition", cd);
    },
  };
}

/** 检查文件是否存在 */
function head(key) {
  const fp = filePath(key);
  if (!fs.existsSync(fp)) return null;
  const stat = fs.statSync(fp);
  const metaPath = fp + ".meta.json";
  const metadata = fs.existsSync(metaPath)
    ? JSON.parse(fs.readFileSync(metaPath, "utf-8"))
    : {};
  return {
    key,
    size: stat.size,
    httpMetadata: metadata.httpMetadata || {},
    customMetadata: metadata.customMetadata || {},
    uploaded: stat.birthtime,
  };
}

/** 删除文件 */
function del(key) {
  const fp = filePath(key);
  const metaPath = fp + ".meta.json";
  let size = 0;
  if (fs.existsSync(fp)) {
    size = fs.statSync(fp).size;
    fs.unlinkSync(fp);
  }
  if (fs.existsSync(metaPath)) {
    fs.unlinkSync(metaPath);
  }
  return { key, deleted: true, size };
}

/** 列出文件 */
function list(opts = {}) {
  const dir = getStoreDir();
  const limit = opts.limit || 100;

  function walk(d, results = []) {
    const entries = fs.readdirSync(d, { withFileTypes: true });
    for (const ent of entries) {
      if (results.length >= limit * 2) break;
      if (ent.isDirectory()) {
        walk(path.join(d, ent.name), results);
      } else if (!ent.name.endsWith(".meta.json")) {
        const full = path.join(d, ent.name);
        const rel = path.relative(getStoreDir(), full);
        results.push({
          key: rel,
          size: fs.statSync(full).size,
          uploaded: fs.statSync(full).birthtime,
        });
      }
    }
    return results;
  }

  const all = walk(dir);
  const objects = all.slice(0, limit);
  const truncated = all.length > limit;

  return { objects, truncated, cursor: truncated ? objects[objects.length - 1].key : undefined };
}

module.exports = { put, get, head, del, list };
