/**
 * 集合 (collection) handler — 将多个文件打包分享
 */

const crypto = require("crypto");
const {
  jsonResponse, errorResponse, formatBytes, formatRemainingSeconds,
  escapeHtml, buildBaseUrl, randomId, getEnv,
} = require("../lib/utils");
const { rateLimit } = require("../lib/ratelimit");
const { getVisitorToken, getClientIp, checkOwnership } = require("../lib/visitor");
const db = require("../lib/db");

const MAX_FILES_PER_COLLECTION = 500;
const MAX_COLLECTION_BYTES = 25 * 1024 * 1024 * 1024;

// ── Password ────────────────────────────────────────────────────────────

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  const saltHex = Buffer.from(salt).toString("hex");
  const hashHex = Buffer.from(new Uint8Array(bits)).toString("hex");
  return `pbkdf2:${saltHex}:${hashHex}`;
}

async function verifyPasswordHash(password, stored) {
  if (!stored || !stored.startsWith("pbkdf2:")) return false;
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const salt = Buffer.from(parts[1], "hex");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  return Buffer.from(new Uint8Array(bits)).toString("hex") === parts[2];
}

// ── Collection share page ───────────────────────────────────────────────

function collectionSharePage(col, baseUrl) {
  const fileRows = (col.files || []).map(f => `
    <div class="file-row">
      <div class="file-icon">📄</div>
      <div class="file-info">
        <div class="file-name">${escapeHtml(f.filename)}</div>
        <div class="file-meta">${formatBytes(f.size)}</div>
      </div>
      <a class="btn btn-sm btn-primary" href="${baseUrl}/view/${encodeURIComponent(f.key)}" target="_blank">预览</a>
    </div>`).join("");

  return `<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(filesSummary(col))} · 临时文件</title>
  <style>
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#0c0a09;color:#fafaf9;min-height:100vh;-webkit-font-smoothing:antialiased}
    .ambient-bg{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0}
    .ambient-orb{position:absolute;top:-200px;left:-200px;width:800px;height:800px;border-radius:50%;background:radial-gradient(circle,rgba(236,72,153,0.18) 0%,rgba(236,72,153,0.06) 40%,transparent 70%);animation:orb-pulse 8s ease-in-out infinite}
    @keyframes orb-pulse{0%,100%{transform:scale(1);opacity:0.7}50%{transform:scale(1.08);opacity:1}}
    .nav{position:relative;z-index:50;display:flex;align-items:center;justify-content:space-between;padding:24px 32px}
    .nav-logo{font-size:20px;font-weight:600;letter-spacing:-0.3px}
    .nav-logo span{color:#ec4899}
    .container{max-width:560px;margin:0 auto;padding:0 24px;position:relative;z-index:10}
    .card{background:rgba(28,25,23,0.7);backdrop-filter:blur(24px);border:1px solid rgba(255,255,255,0.08);border-radius:20px;padding:32px;box-shadow:0 4px 32px rgba(0,0,0,0.3);margin-bottom:24px}
    .collection-header{text-align:center;margin-bottom:24px}
    .collection-icon{display:inline-flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:18px;background:rgba(236,72,153,0.1);border:1px solid rgba(236,72,153,0.2);font-size:34px;margin-bottom:14px;position:relative}
    h1{font-size:22px;font-weight:700;margin-bottom:4px}
    .stats{display:flex;justify-content:center;gap:16px;color:#a1a1aa;font-size:13px;margin-top:8px;flex-wrap:wrap}
    .file-list{display:grid;gap:6px;margin-top:20px}
    .file-row{display:flex;align-items:center;gap:12px;padding:12px 16px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px}
    .file-icon{width:40px;height:40px;border-radius:10px;background:rgba(255,255,255,0.04);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0}
    .file-info{flex:1;min-width:0}
    .file-name{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .file-meta{font-size:12px;color:#71717a;margin-top:2px}
    .btn{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:10px;font-size:13px;font-weight:600;border:none;cursor:pointer;text-decoration:none;transition:all 0.18s ease}
    .btn-primary{background:linear-gradient(135deg,#ec4899,#db2777);color:#fff}
    .btn-primary:hover{transform:translateY(-1px);box-shadow:0 8px 30px rgba(236,72,153,0.3)}
    .btn-sm{padding:7px 13px;font-size:12px}
    .password-form{display:flex;gap:8px;margin-top:16px}
    .password-form input{flex:1;padding:10px 14px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:10px;color:#fafaf9;font-size:14px;outline:none}
    .password-form input:focus{border-color:#ec4899}
    .error-msg{color:#fca5a5;font-size:13px;margin-top:6px;text-align:center}
    @media(max-width:640px){.nav{padding:16px}.container{padding:0 12px}.card{padding:20px 16px}}
  </style>
</head>
<body>
<div class="ambient-bg"><div class="ambient-orb"></div></div>
<nav class="nav"><a href="/" class="nav-logo">temp<span>media</span></a></nav>
<div class="container">
  <div class="card" id="collectionCard">
    <div class="collection-header">
      <div class="collection-icon">📁</div>
      <h1>${escapeHtml(filesSummary(col))}</h1>
      <div class="stats">
        <span>${col.fileCount || 0} 个文件</span>
        <span style="width:3px;height:3px;border-radius:50%;background:#71717a;display:inline-block;margin:auto 0"></span>
        <span>${formatBytes(col.totalSize || 0)}</span>
        ${col.expiresAt ? `<span style="width:3px;height:3px;border-radius:50%;background:#71717a;display:inline-block;margin:auto 0"></span><span>${formatExpiry(col.expiresAt)}</span>` : ""}
      </div>
    </div>
    ${col.password ? `<div id="passwordGate" class="password-form">
      <input type="password" id="passwordInput" placeholder="输入密码访问文件" />
      <button class="btn btn-primary btn-sm" onclick="verifyPassword()">解锁</button>
    </div><div id="passwordError" class="error-msg"></div>` : ""}
    <div id="fileSection" ${col.password ? 'style="display:none"' : ""}>
      <div class="file-list">${fileRows}</div>
    </div>
  </div>
</div>
${col.password ? `<script>
async function verifyPassword(){
  const pw=document.getElementById('passwordInput').value;
  const res=await fetch('/api/collection/${col.id}/verify-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:pw})});
  if(res.ok){
    document.getElementById('passwordGate').style.display='none';
    document.getElementById('passwordError').textContent='';
    document.getElementById('fileSection').style.display='';
  }else{
    const d=await res.json();
    document.getElementById('passwordError').textContent=d.error||'密码错误';
  }
}
</script>` : ""}
</body>
</html>`;
}

function filesSummary(col) {
  return (col.fileCount || 0) ? `${col.fileCount} 个文件` : "空集合";
}

function formatExpiry(dateStr) {
  const ms = Date.parse(dateStr) - Date.now();
  if (ms <= 0) return "已过期";
  const days = Math.ceil(ms / 86400000);
  return days >= 1 ? `${days} 天后过期` : "今天过期";
}

// ── Handlers ──────────────────────────────────────────────────────────────

async function getCollection(id) {
  return db.collectionGet(id);
}

async function saveCollection(col) {
  db.collectionPut(col.id, col);
}

async function handleCreate(req, res) {
  const rl = await rateLimit(req, "collection:create", 10);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const body = req.body || {};
  const expectedFileCount = Math.min(Math.max(parseInt(body.expected_file_count) || 0, 0), MAX_FILES_PER_COLLECTION);
  const password = typeof body.password === "string" && body.password.length >= 4 && body.password.length <= 100 ? body.password : null;
  const days = Math.min(Math.max(parseInt(body.days) || Math.floor(getEnv("MEDIA_TTL_SECONDS", 86400) / 86400), 1), 7);

  const id = randomId().slice(0, 12);
  const expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
  const visitorToken = getVisitorToken(req);
  const creatorIp = getClientIp(req);

  const col = {
    id,
    createdAt: new Date().toISOString(),
    expiresAt,
    visitorToken,
    creatorIp,
    password: password ? await hashPassword(password) : null,
    maxDownloads: null,
    downloadCount: 0,
    expectedFileCount,
    isReady: false,
    files: [],
    fileCount: 0,
    totalSize: 0,
  };

  await saveCollection(col);
  const baseUrl = buildBaseUrl(req);

  res.status(201).json({
    success: true,
    collection: {
      id: col.id,
      url: `${baseUrl}/c/${col.id}`,
      expires_at: col.expiresAt,
      file_count: col.fileCount,
      total_size: col.totalSize,
      password_set: !!col.password,
    },
  });
}

async function handleStatus(req, res, id) {
  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found or expired" });

  const pwHeader = req.headers["x-collection-password"] || req.query.password || "";
  if (col.password) {
    if (!pwHeader || !(await verifyPasswordHash(pwHeader, col.password))) {
      return res.status(401).json({ error: "Password required" });
    }
  }

  res.json({
    success: true,
    files: col.files.map(f => ({
      id: f.key.slice(0, 9),
      filename: f.filename,
      size: f.size,
      human_size: formatBytes(f.size),
      file_type: f.contentType || "file",
    })),
    is_uploading: !col.isReady,
    file_count: col.fileCount,
    expected_file_count: col.expectedFileCount,
    total_size: col.totalSize,
    human_total_size: formatBytes(col.totalSize),
    password_protected: !!col.password,
    expires_at: col.expiresAt,
    download_count: col.downloadCount,
    max_downloads: col.maxDownloads,
  });
}

async function handleReady(req, res, id) {
  const rl = await rateLimit(req, "collection:ready", 30);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });
  if (!(await checkOwnership(req, col))) return res.status(403).json({ error: "Not authorized" });

  col.isReady = true;
  await saveCollection(col);
  res.json({ success: true });
}

async function handleDelete(req, res, id) {
  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });
  if (!(await checkOwnership(req, col))) return res.status(403).json({ error: "Not authorized" });

  for (const f of (col.files || [])) {
    try { await require("../lib/meta").deleteObjectAndMeta(f.key); } catch (_) {}
  }
  db.collectionDelete(id);
  res.json({ success: true });
}

async function handleSetPassword(req, res, id) {
  const rl = await rateLimit(req, "collection:password", 10);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });
  if (!(await checkOwnership(req, col))) return res.status(403).json({ error: "Not authorized" });

  const pw = String(req.body?.password || "");
  if (pw.length < 4 || pw.length > 100) return res.status(422).json({ error: "Password must be 4-100 characters" });

  col.password = await hashPassword(pw);
  await saveCollection(col);
  res.json({ success: true });
}

async function handleRemovePassword(req, res, id) {
  const rl = await rateLimit(req, "collection:password", 10);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });
  if (!(await checkOwnership(req, col))) return res.status(403).json({ error: "Not authorized" });

  col.password = null;
  await saveCollection(col);
  res.json({ success: true });
}

async function handleVerifyPassword(req, res, id) {
  const rl = await rateLimit(req, "collection:verify-pw", 5);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });
  if (!col.password) return res.json({ success: true, has_password: false });

  const pw = String(req.body?.password || "");
  if (await verifyPasswordHash(pw, col.password)) {
    return res.json({ success: true });
  }
  res.status(401).json({ error: "Incorrect password" });
}

async function handleSetExpiry(req, res, id) {
  const rl = await rateLimit(req, "collection:expiry", 10);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });
  if (!(await checkOwnership(req, col))) return res.status(403).json({ error: "Not authorized" });

  const days = parseInt(req.body?.days);
  if (isNaN(days) || days < 1 || days > 7) return res.status(422).json({ error: "days must be 1-7" });

  col.expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
  await saveCollection(col);
  res.json({ success: true, expires_at: col.expiresAt });
}

async function handleSetMaxDownloads(req, res, id) {
  const rl = await rateLimit(req, "collection:max-dl", 10);
  if (rl) return res.status(rl.status).set(rl.headers).send(rl.body);

  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });
  if (!(await checkOwnership(req, col))) return res.status(403).json({ error: "Not authorized" });

  const max = req.body?.max_downloads === null || req.body?.max_downloads === undefined ? null : parseInt(req.body.max_downloads);
  if (max !== null && (isNaN(max) || max < 1 || max > 1000)) {
    return res.status(422).json({ error: "max_downloads must be 1-1000 or null" });
  }
  if (max !== null && max <= col.downloadCount) {
    return res.status(422).json({ error: "max_downloads must exceed current download count" });
  }

  col.maxDownloads = max;
  await saveCollection(col);
  res.json({ success: true, max_downloads: col.maxDownloads });
}

async function addFileToCollection(collectionId, fileInfo) {
  const col = await getCollection(collectionId);
  if (!col) return false;

  if (col.fileCount >= MAX_FILES_PER_COLLECTION) return false;
  if (col.totalSize + fileInfo.size > MAX_COLLECTION_BYTES) return false;

  col.files.push({
    key: fileInfo.key,
    filename: fileInfo.filename,
    size: fileInfo.size,
    contentType: fileInfo.contentType || "application/octet-stream",
  });
  col.fileCount = col.files.length;
  col.totalSize += fileInfo.size;

  if (col.expectedFileCount > 0 && col.fileCount >= col.expectedFileCount) {
    col.isReady = true;
  }

  await saveCollection(col);
  return true;
}

async function handleCollectionPage(req, res, id) {
  const col = await getCollection(id);
  if (!col) {
    return res.status(404).send(
      `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 · 临时文件</title><style>body{font-family:-apple-system,sans-serif;background:#0c0a09;color:#fafaf9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.box{text-align:center;padding:40px}h1{font-size:24px}.sub{color:#71717a;margin-top:8px}a{color:#ec4899}</style></head><body><div class="box"><h1>&#128683; 集合不存在或已过期</h1><div class="sub">该分享链接已失效</div><a href="/" style="display:inline-block;margin-top:20px">← 返回首页</a></div></body></html>`
    );
  }

  if (col.maxDownloads !== null && col.downloadCount >= col.maxDownloads) {
    return res.status(410).send(
      `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>已过期 · 临时文件</title><style>body{font-family:-apple-system,sans-serif;background:#0c0a09;color:#fafaf9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.box{text-align:center;padding:40px}h1{font-size:24px}.sub{color:#71717a;margin-top:8px}a{color:#ec4899}</style></head><body><div class="box"><h1>&#9203; 已达下载上限</h1><div class="sub">该分享已达到最大下载次数</div><a href="/" style="display:inline-block;margin-top:20px">← 返回首页</a></div></body></html>`
    );
  }

  res.send(collectionSharePage(col, buildBaseUrl(req)));
}

async function handleCollectionJson(req, res, id) {
  const col = await getCollection(id);
  if (!col) return res.status(404).json({ error: "Collection not found" });

  const pwHeader = req.headers["x-collection-password"] || "";
  if (col.password && (!pwHeader || !(await verifyPasswordHash(pwHeader, col.password)))) {
    return res.json({ success: true, password_protected: true, files: [] });
  }

  res.json({
    success: true,
    collection: {
      id: col.id,
      created_at: col.createdAt,
      expires_at: col.expiresAt,
      file_count: col.fileCount,
      total_size: col.totalSize,
      human_total_size: formatBytes(col.totalSize),
      is_ready: col.isReady,
      password_protected: !!col.password,
      max_downloads: col.maxDownloads,
      download_count: col.downloadCount,
    },
    files: col.files.map(f => ({
      filename: f.filename,
      size: f.size,
      human_size: formatBytes(f.size),
      file_type: f.contentType || "file",
      view_url: `${buildBaseUrl(req)}/view/${encodeURIComponent(f.key)}`,
    })),
  });
}

module.exports = {
  handleCreate, handleStatus, handleReady, handleDelete,
  handleSetPassword, handleRemovePassword, handleVerifyPassword,
  handleSetExpiry, handleSetMaxDownloads, addFileToCollection,
  handleCollectionPage, handleCollectionJson,
};
