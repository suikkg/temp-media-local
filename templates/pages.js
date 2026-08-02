import { escapeHtml, formatBytes } from "../lib/utils.js";

// ── Shared dark theme CSS ──────────────────────────────────────────────────
const THEME = {
  bg: "#0c0a09",
  surface: "#1c1917",
  card: "rgba(28,25,23,0.7)",
  border: "rgba(255,255,255,0.08)",
  borderHover: "rgba(255,255,255,0.14)",
  text: "#fafaf9",
  muted: "#a1a1aa",
  subtle: "#71717a",
  accent: "#ec4899",
  accentHover: "#f472b6",
  accentGradient: "linear-gradient(135deg, #ec4899 0%, #db2777 100%)",
};

function darkReset() {
  return `
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    body{
      font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
      background:${THEME.bg};color:${THEME.text};
      min-height:100vh;line-height:1.5;
      -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;
    }
    a{color:inherit;text-decoration:none}
  `;
}

function sharedComponents() {
  return `
    /* Toast */
    .toast{
      position:fixed;bottom:24px;right:24px;z-index:9999;
      background:${THEME.surface};color:${THEME.text};
      padding:12px 20px;border-radius:12px;font-size:13px;font-weight:500;
      opacity:0;transform:translateY(12px);pointer-events:none;
      transition:all 0.25s cubic-bezier(0.4,0,0.2,1);
      border:1px solid ${THEME.border};
      box-shadow:0 20px 60px rgba(0,0,0,0.5);
    }
    .toast.show{opacity:1;transform:translateY(0);}

    /* Ambient background */
    .ambient-bg{
      position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0;
    }
    .ambient-orb{
      position:absolute;top:-200px;left:-200px;
      width:800px;height:800px;border-radius:50%;
      background:radial-gradient(circle,rgba(236,72,153,0.18) 0%,rgba(236,72,153,0.06) 40%,transparent 70%);
      animation:orb-pulse 8s ease-in-out infinite;
    }
    @keyframes orb-pulse{
      0%,100%{transform:scale(1);opacity:0.7}
      50%{transform:scale(1.08);opacity:1}
    }

    /* Particles */
    .particle{
      position:absolute;border-radius:50%;
      background:rgba(236,72,153,0.3);
      animation:float-up linear infinite;
    }
    .particle:nth-child(1){width:3px;height:3px;left:10%;bottom:10%;animation-duration:14s;animation-delay:0s}
    .particle:nth-child(2){width:2px;height:2px;left:25%;bottom:20%;animation-duration:12s;animation-delay:2s}
    .particle:nth-child(3){width:4px;height:4px;left:50%;bottom:5%;animation-duration:16s;animation-delay:4s}
    .particle:nth-child(4){width:2px;height:2px;left:70%;bottom:15%;animation-duration:11s;animation-delay:1s}
    .particle:nth-child(5){width:3px;height:3px;left:85%;bottom:8%;animation-duration:15s;animation-delay:3s}
    @keyframes float-up{
      0%{transform:translateY(0) scale(1);opacity:0}
      10%{opacity:1}
      90%{opacity:0.4}
      100%{transform:translateY(-100vh) scale(0.5);opacity:0}
    }

    /* Glass card */
    .glass-card{
      background:${THEME.card};
      backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);
      border:1px solid ${THEME.border};
      border-radius:20px;
      box-shadow:0 4px 32px rgba(0,0,0,0.3),0 0 0 1px rgba(255,255,255,0.03) inset;
    }

    /* Nav */
    .nav{
      position:relative;z-index:50;
      display:flex;align-items:center;justify-content:space-between;
      padding:24px 32px;
    }
    .nav-logo{
      font-size:20px;font-weight:600;letter-spacing:-0.3px;
      color:${THEME.text};
    }
    .nav-logo span{color:${THEME.accent};}
    .nav-links{display:flex;align-items:center;gap:24px}
    .nav-link{font-size:14px;color:${THEME.subtle};transition:color 0.15s}
    .nav-link:hover{color:${THEME.text}}

    /* Buttons */
    .btn{
      display:inline-flex;align-items:center;gap:8px;
      padding:11px 22px;border-radius:12px;
      font-size:14px;font-weight:600;cursor:pointer;
      border:none;white-space:nowrap;line-height:1.4;
      transition:all 0.2s ease;
    }
    .btn-primary{
      background:${THEME.accentGradient};
      color:#fff;
    }
    .btn-primary:hover{
      transform:translateY(-1px);
      box-shadow:0 8px 30px rgba(236,72,153,0.3);
    }
    .btn-ghost{
      background:transparent;color:${THEME.muted};
      border:1px solid ${THEME.border};
    }
    .btn-ghost:hover{
      background:rgba(255,255,255,0.04);
      border-color:${THEME.borderHover};
      color:${THEME.text};
    }
    .btn-sm{
      padding:7px 14px;font-size:12px;border-radius:9px;
    }
    .btn-xs{
      padding:5px 10px;font-size:11px;border-radius:7px;
    }
    .btn-danger{background:#dc2626;color:#fff}
    .btn-danger:hover{background:#b91c1c;transform:translateY(-1px)}

    .btn:disabled{opacity:0.4;cursor:not-allowed;pointer-events:none}

    /* Footer */
    .page-footer{
      position:relative;z-index:1;
      border-top:1px solid ${THEME.border};
      margin-top:48px;padding:32px 24px;
      text-align:center;
    }
    .page-footer p{font-size:13px;color:${THEME.subtle};}
    .page-footer a{color:${THEME.muted};transition:color 0.15s}
    .page-footer a:hover{color:${THEME.text}}
    .page-footer-links{
      display:flex;gap:16px;flex-wrap:wrap;justify-content:center;
      margin-top:12px;
    }

    /* Container */
    .container{
      max-width:560px;margin:0 auto;padding:0 24px;
    }

    @media(max-width:640px){
      .nav{padding:20px 16px}
      .nav-logo{font-size:18px}
      .nav-links{gap:14px}
      .nav-link{font-size:13px}
      .container{padding:0 16px}
    }
  `;
}

// ── Login page ─────────────────────────────────────────────────────────────
function loginPage(message = "") {
  return `<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>登录 · 临时文件</title>
  <style>
    ${darkReset()}
    ${sharedComponents()}
    body{
      display:flex;align-items:center;justify-content:center;
      min-height:100vh;padding:24px;
    }
    .login-card{
      width:100%;max-width:400px;
      background:${THEME.card};
      backdrop-filter:blur(24px);
      border:1px solid ${THEME.border};
      border-radius:20px;padding:40px 32px;
      box-shadow:0 4px 32px rgba(0,0,0,0.3);
    }
    .login-icon{font-size:40px;text-align:center;margin-bottom:8px}
    .login-title{
      font-size:22px;font-weight:700;text-align:center;margin-bottom:4px;
      color:${THEME.text};
    }
    .login-desc{
      text-align:center;color:${THEME.subtle};font-size:14px;margin-bottom:28px;
    }
    .field{margin-bottom:16px}
    .field label{
      display:block;font-size:11px;font-weight:600;
      color:${THEME.muted};text-transform:uppercase;
      letter-spacing:0.06em;margin-bottom:6px;
    }
    .field input{
      width:100%;padding:12px 16px;
      background:rgba(255,255,255,0.04);
      border:1px solid ${THEME.border};
      border-radius:12px;color:${THEME.text};
      font-size:15px;outline:none;
      transition:border-color 0.2s,box-shadow 0.2s;
    }
    .field input:focus{
      border-color:${THEME.accent};
      box-shadow:0 0 0 3px rgba(236,72,153,0.12);
    }
    .field input::placeholder{color:${THEME.subtle}}
    .login-btn{
      width:100%;padding:13px 20px;margin-top:8px;
      background:${THEME.accentGradient};
      color:#fff;border:none;border-radius:12px;
      font-size:15px;font-weight:600;cursor:pointer;
      transition:all 0.2s ease;
    }
    .login-btn:hover{
      transform:translateY(-1px);
      box-shadow:0 8px 30px rgba(236,72,153,0.3);
    }
    .error-msg{
      margin-top:16px;padding:12px 16px;
      background:rgba(239,68,68,0.1);
      border:1px solid rgba(239,68,68,0.2);
      border-radius:10px;color:#fca5a5;
      font-size:13px;text-align:center;
    }
    .back-link{
      display:block;text-align:center;margin-top:20px;
      color:${THEME.subtle};font-size:13px;
      transition:color 0.15s;
    }
    .back-link:hover{color:${THEME.text}}
    @media(max-width:440px){
      .login-card{padding:28px 20px;border-radius:16px}
    }
  </style>
</head>
<body>
  <div class="ambient-bg">
    <div class="ambient-orb"></div>
    <div class="particle"></div><div class="particle"></div><div class="particle"></div>
  </div>
  <div class="login-card" style="position:relative;z-index:10;">
    <div class="login-icon">&#128274;</div>
    <h1 class="login-title">管理员登录</h1>
    <p class="login-desc">临时文件服务管理控制台</p>
    <form method="post" action="/login">
      <div class="field">
        <label>用户名</label>
        <input name="username" autocomplete="username" placeholder="输入用户名" required />
      </div>
      <div class="field">
        <label>密码</label>
        <input name="password" type="password" autocomplete="current-password" placeholder="输入密码" required />
      </div>
      <button type="submit" class="login-btn">登 录</button>
    </form>
    ${message ? `<div class="error-msg">${escapeHtml(message)}</div>` : ""}
    <a href="/" class="back-link">← 返回首页</a>
  </div>
</body>
</html>`;
}

// ── Public home page ───────────────────────────────────────────────────────
function publicHomePage(items) {
  items = items || [];
  // Serialize initial data for client-side rendering
  const itemsJSON = JSON.stringify(items).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

  return `<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>共享文件</title>
  <style>
    :root{
      --bg:#0c0a09;--surface:#1c1917;--border:rgba(255,255,255,0.08);
      --border-hover:rgba(255,255,255,0.14);--text:#fafaf9;--muted:#a1a1aa;
      --subtle:#71717a;--accent:#ec4899;--accent-hover:#f472b6;
    }
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    body{
      font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
      background:var(--bg);color:var(--text);min-height:100vh;line-height:1.5;
    }
    a{color:inherit;text-decoration:none}
    .nav{
      display:flex;align-items:center;justify-content:space-between;
      padding:14px 20px;border-bottom:1px solid var(--border);
      position:sticky;top:0;z-index:10;background:rgba(12,10,9,0.85);
      backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
    }
    .nav-logo{font-size:17px;font-weight:700;letter-spacing:-0.3px}
    .nav-logo span{color:var(--accent)}
    .nav-link{font-size:13px;color:var(--muted);padding:6px 14px;border-radius:8px;transition:all .15s}
    .nav-link:hover{background:rgba(255,255,255,0.04);color:var(--text)}
    .container{max-width:800px;margin:0 auto;padding:16px 20px 40px}

    .toolbar{
      display:flex;align-items:center;justify-content:space-between;
      gap:12px;flex-wrap:wrap;
      padding:12px 0;border-bottom:1px solid var(--border);margin-bottom:14px;
    }
    .stat-bar{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--subtle);}
    .stat-dot{width:3px;height:3px;border-radius:50%;background:#52525b}
    .sort-select{
      padding:6px 10px;background:rgba(255,255,255,0.03);border:1px solid var(--border);
      border-radius:8px;color:var(--text);font-size:12px;outline:none;cursor:pointer;
    }
    .sort-select:focus{border-color:var(--accent)}

    .cat-tabs{
      display:flex;gap:6px;flex-wrap:wrap;padding:0 0 12px 0;
      border-bottom:1px solid var(--border);margin-bottom:0;
    }
    .cat-tab{
      padding:6px 12px;border-radius:8px;font-size:12px;font-weight:500;
      background:rgba(255,255,255,0.02);color:var(--muted);
      border:1px solid var(--border);cursor:pointer;transition:all .15s;
      white-space:nowrap;
    }
    .cat-tab:hover{background:rgba(255,255,255,0.04);color:var(--text)}
    .cat-tab.active{background:rgba(236,72,153,0.12);color:var(--accent);border-color:rgba(236,72,153,0.25)}

    .file-list{display:flex;flex-direction:column;gap:4px}
    .file-row{
      display:flex;align-items:center;gap:12px;
      padding:12px 14px;border-radius:12px;
      border:1px solid rgba(255,255,255,0.05);
      transition:border-color .15s;
    }
    .file-row:hover{border-color:rgba(255,255,255,0.12)}
    .file-icon{
      font-size:22px;width:40px;height:40px;display:flex;align-items:center;
      justify-content:center;flex-shrink:0;border-radius:10px;
      background:rgba(255,255,255,0.03);
    }
    .file-info{flex:1;min-width:0}
    .file-name{font-size:14px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .file-name .perm-badge{
      display:inline-block;font-size:10px;margin-left:4px;
      background:rgba(236,72,153,0.1);color:var(--accent);
      padding:1px 5px;border-radius:4px;vertical-align:middle;
    }
    .file-meta{font-size:11px;color:var(--subtle);margin-top:2px;display:flex;gap:10px;flex-wrap:wrap}
    .btn{
      display:inline-flex;align-items:center;padding:6px 14px;border-radius:8px;
      font-size:12px;font-weight:600;transition:all .15s;white-space:nowrap;border:none;cursor:pointer;
    }
    .btn-dl{background:linear-gradient(135deg,var(--accent),#db2777);color:#fff}
    .btn-dl:hover{transform:translateY(-1px);box-shadow:0 4px 16px rgba(236,72,153,0.25)}
    .empty{text-align:center;padding:60px 20px;color:var(--subtle)}
    .empty-icon{font-size:40px;margin-bottom:10px;opacity:.5}
    .empty p{font-size:14px}
    footer{text-align:center;padding:16px;font-size:11px;color:#52525b;border-top:1px solid rgba(255,255,255,0.04)}
    footer a:hover{color:var(--muted)}
    @media(max-width:540px){
      .file-row{flex-wrap:wrap}
      .file-actions{width:100%;display:flex;gap:8px}
      .file-actions .btn{flex:1;justify-content:center}
      .toolbar{flex-direction:column;align-items:flex-start}
    }
  </style>
</head>
<body>
<nav class="nav">
  <a href="/" class="nav-logo">temp<span>media</span></a>
  <a href="/login" class="nav-link">管理</a>
</nav>
<div class="container">
  <div class="cat-tabs" id="catTabs">
    <button class="cat-tab active" data-cat="">全部</button>
    <button class="cat-tab" data-cat="video">🎬 视频</button>
    <button class="cat-tab" data-cat="image">🖼️ 图片</button>
    <button class="cat-tab" data-cat="audio">🎵 音频</button>
    <button class="cat-tab" data-cat="archive">📦 压缩包</button>
    <button class="cat-tab" data-cat="script">📜 脚本</button>
    <button class="cat-tab" data-cat="document">📄 文档</button>
    <button class="cat-tab" data-cat="other">📎 其他</button>
  </div>
  <div class="toolbar">
    <div class="stat-bar" id="statBar"><span>加载中...</span></div>
    <select class="sort-select" id="sortSelect">
      <option value="newest">🕐 最新优先</option>
      <option value="oldest">🕐 最早优先</option>
      <option value="largest">📦 最大优先</option>
      <option value="smallest">📦 最小优先</option>
    </select>
  </div>
  <div class="file-list" id="fileList"></div>
</div>
<footer>
  <a href="/login">管理入口</a> &middot; 临时文件自动过期 &middot; ♾️ 永久保留
</footer>
<script>
(function(){
  const catIcons = { video:'🎬', image:'🖼️', audio:'🎵', archive:'📦', script:'📜', document:'📄', other:'📎' };
  const U = ['B','KB','MB','GB','TB'];
  function F(b){if(!b)return'';var k=1000,i=Math.floor(Math.log(b)/Math.log(k));return Math.round(b/Math.pow(k,i)*10)/10+' '+U[i];}
  function D(v){if(!v)return'';var d=new Date(v);return isNaN(d.getTime())?'':d.toLocaleString('zh-CN');}

  // Initial data from server
  var allItems = ${itemsJSON};
  var currentCategory = '';
  var currentSort = 'newest';

  // Fetch fresh data
  fetch('/api/public-files').then(function(r){return r.json();}).then(function(d){
    if(d.items && d.items.length) allItems = d.items;
    render();
  }).catch(function(){ render(); });

  // Category tabs
  document.getElementById('catTabs').addEventListener('click', function(e){
    var btn = e.target.closest('.cat-tab');
    if(!btn) return;
    currentCategory = btn.dataset.cat || '';
    document.querySelectorAll('.cat-tab').forEach(function(b){ b.classList.toggle('active', b===btn); });
    render();
  });

  // Sort
  document.getElementById('sortSelect').addEventListener('change', function(){
    currentSort = this.value;
    render();
  });

  function render(){
    var filtered = allItems.slice();
    if(currentCategory){
      filtered = filtered.filter(function(f){ return f.category === currentCategory; });
    }
    // Sort
    filtered.sort(function(a,b){
      switch(currentSort){
        case 'oldest': return (a.uploadedAt?new Date(a.uploadedAt).getTime():0) - (b.uploadedAt?new Date(b.uploadedAt).getTime():0);
        case 'largest': return b.size - a.size;
        case 'smallest': return a.size - b.size;
        default: return (b.uploadedAt?new Date(b.uploadedAt).getTime():0) - (a.uploadedAt?new Date(a.uploadedAt).getTime():0);
      }
    });

    var totalSize = 0;
    filtered.forEach(function(f){ totalSize += f.size||0; });

    document.getElementById('statBar').innerHTML = filtered.length
      ? '<span>'+filtered.length+' 个文件</span><span class="stat-dot"></span><span>'+F(totalSize)+'</span>'
      : '<span>暂无文件</span>';

    var list = document.getElementById('fileList');
    if(!filtered.length){
      list.innerHTML = '<div class="empty"><div class="empty-icon">📭</div><p>暂无共享文件</p></div>';
      return;
    }

    var html = '';
    filtered.forEach(function(f){
      var icon = catIcons[f.category] || '📎';
      var permBadge = f.permanent ? '<span class="perm-badge">♾️</span>' : '';
      var dl = f.directDlUrl ? '<a class="btn btn-dl" href="'+f.directDlUrl.replace(/"/g,'&quot;')+'">下载</a>' : '';
      html += '<a class="file-row" href="'+(f.directDlUrl||'#').replace(/"/g,'&quot;')+'">'+
        '<div class="file-icon">'+icon+'</div>'+
        '<div class="file-info">'+
          '<div class="file-name">'+
            (f.filename||f.key||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+
            permBadge+
          '</div>'+
          '<div class="file-meta">'+
            '<span>'+F(f.size)+'</span>'+
            (f.uploadedAt ? '<span>'+D(f.uploadedAt)+'</span>' : '')+
          '</div>'+
        '</div>'+
        '<div class="file-actions">'+dl+'</div>'+
      '</a>';
    });
    list.innerHTML = html;
  }
})();
</script>
</body>
</html>`;
}

// ── Admin styles (single shared dark theme for admin) ──────────────────────
function adminStyles() {
  return `
    :root{
      --bg:${THEME.bg};
      --surface:${THEME.surface};
      --card:${THEME.card};
      --border:${THEME.border};
      --border-hover:${THEME.borderHover};
      --text:${THEME.text};
      --muted:${THEME.muted};
      --subtle:${THEME.subtle};
      --accent:${THEME.accent};
      --accent-hover:${THEME.accentHover};
      --accent-gradient:${THEME.accentGradient};
      --danger:#ef4444;
      --danger-hover:#dc2626;
      --success:#22c55e;
      --warning:#f59e0b;
      --radius:14px;
      --radius-sm:10px;
    }
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    body{
      font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
      background:var(--bg);color:var(--text);
      line-height:1.5;min-height:100vh;
      -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;
    }
    a{color:inherit;text-decoration:none}
    button:disabled{opacity:0.4;cursor:not-allowed;pointer-events:none}

    .app-layout{display:flex;min-height:100vh}
    .sidebar{
      width:250px;
      background:var(--surface);
      border-right:1px solid var(--border);
      display:flex;flex-direction:column;
      position:fixed;top:0;left:0;bottom:0;
      z-index:20;padding:24px 0;
    }
    .sidebar-brand{
      padding:0 20px 24px;font-size:18px;font-weight:700;
      color:var(--text);letter-spacing:-0.3px;
      display:flex;align-items:center;gap:10px;
      border-bottom:1px solid var(--border);
      margin-bottom:16px;
    }
    .sidebar-brand span:first-child{font-size:24px}
    .sidebar-brand .accent{color:var(--accent)}
    .sidebar-nav{flex:1;padding:0 12px}
    .sidebar-nav a{
      display:flex;align-items:center;gap:10px;
      padding:10px 14px;border-radius:10px;
      color:var(--muted);font-size:14px;font-weight:500;
      text-decoration:none;transition:all 0.15s ease;margin-bottom:2px;
    }
    .sidebar-nav a:hover{background:rgba(255,255,255,0.04);color:var(--text)}
    .sidebar-nav a.active{background:rgba(236,72,153,0.1);color:var(--accent)}
    .sidebar-nav a .nav-icon{font-size:17px;width:22px;text-align:center}
    .sidebar-footer{padding:16px 20px;border-top:1px solid var(--border)}
    .sidebar-footer a,.sidebar-footer button{
      width:100%;padding:10px 14px;border-radius:10px;
      font-size:13px;font-weight:500;cursor:pointer;
      display:flex;align-items:center;gap:8px;justify-content:center;
      transition:all 0.15s ease;border:none;text-decoration:none;
    }
    .sidebar-footer a:hover{text-decoration:none}
    .btn-sidebar-out{
      background:rgba(255,255,255,0.03);color:var(--muted);margin-bottom:8px;
    }
    .btn-sidebar-out:hover{background:rgba(255,255,255,0.06);color:var(--text)}
    .btn-logout{
      background:rgba(255,255,255,0.03);color:var(--muted);
    }
    .btn-logout:hover{background:rgba(239,68,68,0.12);color:#fca5a5}

    .main-content{margin-left:250px;flex:1;min-width:0}
    .page-header{
      background:var(--surface);border-bottom:1px solid var(--border);
      padding:20px 28px;position:sticky;top:0;z-index:10;
    }
    .page-header h1{font-size:20px;font-weight:700;color:var(--text)}
    .page-header .sub{color:var(--muted);font-size:13px;margin-top:2px}
    .page-body{padding:24px 28px 48px;max-width:1300px}

    .card{
      background:var(--surface);
      border:1px solid var(--border);
      border-radius:var(--radius);
      padding:24px;margin-bottom:20px;
    }
    .card-header{
      display:flex;align-items:flex-start;justify-content:space-between;
      gap:16px;margin-bottom:20px;
    }
    .card-header h2{font-size:17px;font-weight:700;color:var(--text)}
    .card-header p{color:var(--muted);font-size:13px;margin-top:2px}

    .stats-row{
      display:grid;
      grid-template-columns:repeat(auto-fit,minmax(180px,1fr));
      gap:14px;
    }
    .stat-card{
      background:rgba(255,255,255,0.02);
      border:1px solid var(--border);
      border-radius:var(--radius-sm);padding:18px 20px;
      transition:all 0.18s ease;
    }
    .stat-card:hover{border-color:var(--border-hover)}
    .stat-card .stat-icon{font-size:22px;margin-bottom:8px}
    .stat-card .stat-value{font-size:24px;font-weight:700;color:var(--text)}
    .stat-card .stat-label{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:2px}
    .stat-card .stat-sub{font-size:11px;color:var(--subtle);margin-top:3px}

    .progress-strip{margin-top:18px}
    .progress-strip .progress-header{
      display:flex;justify-content:space-between;align-items:center;
      margin-bottom:8px;font-size:13px;font-weight:500;color:var(--muted);
    }
    .progress-track{
      background:rgba(255,255,255,0.06);border-radius:10px;
      height:10px;overflow:hidden;
    }
    .progress-fill{
      height:100%;background:var(--accent-gradient);
      border-radius:10px;width:0%;
      transition:width 0.5s cubic-bezier(0.4,0,0.2,1);
    }

    .btn{
      display:inline-flex;align-items:center;gap:6px;
      padding:9px 16px;border-radius:var(--radius-sm);
      font-size:13px;font-weight:600;cursor:pointer;
      border:none;white-space:nowrap;line-height:1.4;
      transition:all 0.18s ease;
    }
    .btn:hover{text-decoration:none}
    .btn-primary{
      background:var(--accent-gradient);color:#fff;
    }
    .btn-primary:hover{
      transform:translateY(-1px);
      box-shadow:0 8px 30px rgba(236,72,153,0.3);
    }
    .btn-secondary{
      background:rgba(255,255,255,0.04);color:var(--text);
      border:1px solid var(--border);
    }
    .btn-secondary:hover{background:rgba(255,255,255,0.08);border-color:var(--border-hover)}
    .btn-outline{
      background:transparent;color:var(--muted);
      border:1px solid var(--border);
    }
    .btn-outline:hover{background:rgba(255,255,255,0.04);border-color:var(--border-hover);color:var(--text)}
    .btn-danger{background:var(--danger);color:#fff}
    .btn-danger:hover{background:var(--danger-hover);transform:translateY(-1px)}
    .btn-delete-confirm{background:#ef4444;color:#fff;animation:pulse-confirm 0.8s ease-in-out infinite alternate}
    @keyframes pulse-confirm{from{box-shadow:0 0 0 0 rgba(239,68,68,0.4)}to{box-shadow:0 0 0 8px rgba(239,68,68,0)}}
    .btn-xs{padding:5px 10px;font-size:11px;border-radius:7px}
    .btn-sm{padding:7px 13px;font-size:12px;border-radius:8px}
    .btn-group{display:flex;gap:6px;flex-wrap:wrap}

    input[type="text"],input[type="search"],input:not([type]){
      width:100%;padding:11px 14px;
      border:1px solid var(--border);border-radius:var(--radius-sm);
      font-size:14px;color:var(--text);
      background:rgba(255,255,255,0.03);
      transition:all 0.18s ease;outline:none;
    }
    input:focus{
      border-color:var(--accent);
      box-shadow:0 0 0 3px rgba(236,72,153,0.12);
    }
    input::placeholder{color:var(--subtle)}
    label{
      display:block;font-size:11px;font-weight:600;
      color:var(--muted);text-transform:uppercase;
      letter-spacing:0.05em;margin-bottom:6px;
    }

    .form-row{display:grid;grid-template-columns:1fr 1fr;gap:16px}

    .drop-zone{
      border:2px dashed var(--border);border-radius:var(--radius);
      padding:32px 24px;text-align:center;cursor:pointer;
      transition:all 0.2s ease;
      background:rgba(255,255,255,0.02);
    }
    .drop-zone:hover{border-color:var(--border-hover);background:rgba(255,255,255,0.04)}
    .drop-zone.drag-over{border-color:var(--accent);background:rgba(236,72,153,0.04)}
    .drop-zone .dz-icon{font-size:36px;margin-bottom:8px}
    .drop-zone .dz-text{font-size:14px;color:var(--muted)}
    .drop-zone .dz-text b{color:var(--text);font-weight:600}

    .log-box{
      white-space:pre-wrap;background:var(--bg);
      color:var(--muted);padding:14px 18px;
      border-radius:var(--radius-sm);min-height:60px;
      font-size:12px;font-family:"SF Mono","Fira Code","Cascadia Code",monospace;
      line-height:1.6;border:1px solid var(--border);
    }
    .upload-progress{margin-top:16px;display:none}
    .upload-progress.active{display:block}
    .upload-progress .progress-track{height:8px}
    .upload-progress .progress-fill{background:var(--success)}
    .upload-progress .progress-text{
      font-size:12px;color:var(--muted);margin-top:6px;font-weight:500;
    }

    /* Resume section */
    .resume-section { border-color: rgba(236,72,153,0.25); }
    .resume-item {
      display:flex;align-items:center;justify-content:space-between;gap:12px;
      padding:14px 16px;margin-bottom:8px;
      background:rgba(255,255,255,0.02);
      border:1px solid var(--border);border-radius:var(--radius-sm);
      transition:border-color 0.15s;
    }
    .resume-item:hover { border-color: var(--border-hover); }
    .resume-info { flex:1;min-width:0; }
    .resume-name {
      font-size:14px;font-weight:600;color:var(--text);
      overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
    }
    .resume-meta {
      font-size:11px;color:var(--muted);margin-top:3px;
      display:flex;gap:12px;flex-wrap:wrap;
    }
    .resume-bar-wrap {
      width:120px;height:6px;background:rgba(255,255,255,0.06);
      border-radius:3px;overflow:hidden;flex-shrink:0;
    }
    .resume-bar-inner {
      height:100%;background:var(--accent-gradient);
      border-radius:3px;transition:width 0.3s ease;
    }

    .link-list{display:grid;gap:8px;margin-top:14px}
    .link-item{
      display:flex;align-items:center;justify-content:space-between;gap:10px;
      padding:10px 14px;
      background:rgba(255,255,255,0.02);
      border:1px solid var(--border);border-radius:var(--radius-sm);
      font-size:13px;
    }
    .link-item a{word-break:break-all;font-size:13px;color:var(--accent)}

    .table-wrap{
      overflow-x:auto;border-radius:var(--radius-sm);
      border:1px solid var(--border);
    }
    table{width:100%;border-collapse:collapse}
    th{
      padding:12px 14px;font-size:11px;font-weight:600;
      color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;
      text-align:left;background:rgba(255,255,255,0.02);
      border-bottom:1px solid var(--border);
    }
    td{padding:12px 14px;font-size:13px;border-bottom:1px solid var(--border);vertical-align:middle}
    tbody tr{transition:background 0.12s ease}
    tbody tr:hover{background:rgba(255,255,255,0.02)}
    tbody tr:last-child td{border-bottom:none}
    .cell-name{font-weight:600}
    .cell-sub{font-size:11px;color:var(--muted);margin-top:2px;word-break:break-all}

    .badge{
      display:inline-flex;align-items:center;gap:4px;
      padding:3px 9px;border-radius:20px;
      font-size:11px;font-weight:600;letter-spacing:0.2px;
    }
    .badge-info{background:rgba(236,72,153,0.1);color:var(--accent)}
    .badge-danger{background:rgba(239,68,68,0.1);color:#fca5a5}
    .badge-warning{background:rgba(245,158,11,0.1);color:#fcd34d}
    .badge-success{background:rgba(34,197,94,0.1);color:#86efac}

    .cat-tab{
      background:rgba(255,255,255,0.02);color:var(--muted);
      border:1px solid var(--border);border-radius:8px;
      transition:all 0.15s;
    }
    .cat-tab:hover{background:rgba(255,255,255,0.04);color:var(--text)}
    .cat-tab.active{background:rgba(236,72,153,0.12);color:var(--accent);border-color:rgba(236,72,153,0.25)}

    .toast{
      position:fixed;bottom:24px;right:24px;z-index:999;
      background:var(--surface);color:var(--text);
      padding:12px 20px;border-radius:12px;font-size:13px;font-weight:500;
      opacity:0;transform:translateY(12px);
      transition:all 0.25s cubic-bezier(0.4,0,0.2,1);
      pointer-events:none;border:1px solid var(--border);
      box-shadow:0 20px 60px rgba(0,0,0,0.5);
    }
    .toast.show{opacity:1;transform:translateY(0)}

    @media(max-width:800px){
      .sidebar{display:none}
      .main-content{margin-left:0}
      .page-body{padding:16px}
      .page-header{padding:16px}
      .form-row{grid-template-columns:1fr}
      .table-wrap{border:none}
      table,thead,tbody,th,td,tr{display:block;width:100%}
      thead{display:none}
      tr{
        border:1px solid var(--border);border-radius:12px;
        padding:12px;margin-bottom:10px;background:var(--surface);
      }
      td{border:none;padding:6px 0}
      td::before{
        content:attr(data-label);display:block;
        font-size:10px;font-weight:600;color:var(--muted);
        text-transform:uppercase;letter-spacing:0.05em;margin-bottom:2px;
      }
      .btn-group{gap:4px}
    }
  `;
}

// ── Admin shell ────────────────────────────────────────────────────────────
function adminShell({ title, active, body }) {
  const navItems = [
    { href: "/admin", label: "文件管理", key: "files", icon: "&#128193;" },
    { href: "/admin/stats", label: "存储统计", key: "stats", icon: "&#128202;" },
    { href: "/admin/r2", label: "图床文件", key: "r2", icon: "&#128444;" },
  ];
  const navHtml = navItems
    .map((item) => `<a href="${item.href}" class="${active === item.key ? "active" : ""}"><span class="nav-icon">${item.icon}</span>${item.label}</a>`)
    .join("");
  return `<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>${adminStyles()}</style>
</head>
<body>
<div class="app-layout">
  <aside class="sidebar">
    <div class="sidebar-brand">
      <span>&#128640;</span>
      <span>Temp<span class="accent">Media</span></span>
    </div>
    <nav class="sidebar-nav">${navHtml}</nav>
    <div class="sidebar-footer">
      <a href="/" class="btn-sidebar-out">&#127968; 返回首页</a>
      <form id="logout" method="post" action="/logout" style="margin:0">
        <button type="submit" class="btn-logout">&#128682; 退出登录</button>
      </form>
    </div>
  </aside>
  <main class="main-content">
    ${body}
  </main>
</div>
</body>
</html>`;
}

// ── Admin page: file management ────────────────────────────────────────────
function adminPage() {
  const body = `
  <div class="page-header">
    <h1>文件管理</h1>
    <div class="sub">单文件 <span id="headerMaxFile">-</span>，总上限 <span id="headerMaxTotal">-</span>，默认 <span id="headerTtl">-</span> 后自动删除</div>
  </div>
  <div class="page-body">

  <section class="card">
    <div class="card-header">
      <div>
        <h2>存储概览</h2>
        <p>当前使用情况</p>
      </div>
      <button class="btn btn-secondary btn-xs" id="refreshStatus">刷新</button>
    </div>
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-icon">&#128451;</div>
        <div class="stat-label">已占用空间</div>
        <div class="stat-value" id="statusTotal">-</div>
        <div class="stat-sub" id="statusBreakdown"></div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">&#127758;</div>
        <div class="stat-label">空间上限</div>
        <div class="stat-value" id="statusLimit">-</div>
        <div class="stat-sub" id="statusPercent"></div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">&#128220;</div>
        <div class="stat-label">单文件上限</div>
        <div class="stat-value" id="statusMaxFile">-</div>
        <div class="stat-sub" id="statusTtl"></div>
      </div>
    </div>
    <div class="progress-strip">
      <div class="progress-header">
        <span>使用进度</span>
        <span style="font-size:12px;color:var(--muted)" id="statusNote"></span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" id="usageBar"></div>
      </div>
    </div>
  </section>

  <section class="card" id="uploadSection">
    <div class="card-header">
      <div>
        <h2>上传文件</h2>
        <p>拖拽或点击选择，同组 HLS 文件请填写相同 Group ID</p>
      </div>
    </div>
    <div class="form-row">
      <div>
        <label for="groupId">Group ID（可选）</label>
        <input id="groupId" placeholder="留空则自动生成" />
      </div>
    </div>
    <div class="form-row" style="margin-top: 12px; display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
      <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--muted);cursor:pointer;">
        <input type="checkbox" id="permanentUpload" style="accent-color:var(--accent);" />
        永久保留
      </label>
      <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--accent);cursor:pointer;">
        <input type="checkbox" id="toR2Upload" style="accent-color:var(--accent);" />
        🖼 同步图床(R2)
      </label>
      <div style="display:flex;align-items:center;gap:6px;">
        <label for="uploadCategory" style="font-size:12px;color:var(--muted);white-space:nowrap;">分类</label>
        <select id="uploadCategory" style="padding:6px 10px;background:rgba(255,255,255,0.04);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:12px;">
          <option value="">自动检测</option>
          <option value="video">🎬 视频</option>
          <option value="image">🖼️ 图片</option>
          <option value="audio">🎵 音频</option>
          <option value="archive">📦 压缩包</option>
          <option value="script">📜 脚本/代码</option>
          <option value="document">📄 文档</option>
          <option value="other">📎 其他</option>
        </select>
      </div>
    </div>
    <div style="margin-top: 14px;">
      <label>选择文件</label>
      <div class="drop-zone" id="dropZone">
        <div class="dz-icon">&#128229;</div>
        <div class="dz-text">拖拽文件到此处，或 <b>点击选择</b></div>
        <input id="files" type="file" multiple style="display:none" />
        <div style="margin-top: 10px; font-size: 12px; color: var(--muted); font-weight: 500;" id="fileCount"></div>
      </div>
    </div>
    <div style="margin-top: 14px;">
      <button class="btn btn-primary" id="upload">开始上传</button>
    </div>
    <div class="upload-progress" id="progressWrap">
      <div class="progress-track">
        <div class="progress-fill" id="uploadProgressBar"></div>
      </div>
      <div class="progress-text" id="uploadProgressText"></div>
      <div id="tokenDisplay" style="display:none;margin-top:10px;padding:10px 14px;background:rgba(236,72,153,0.08);border:1px solid rgba(236,72,153,0.2);border-radius:10px;">
        <div style="font-size:11px;color:var(--muted);margin-bottom:4px;">上传令牌（可用于续传）</div>
        <div style="display:flex;align-items:center;gap:8px;">
          <code id="tokenCode" style="flex:1;font-size:12px;color:var(--accent);word-break:break-all;font-family:monospace;"></code>
          <button class="btn btn-xs" id="copyToken" style="flex-shrink:0;">复制</button>
        </div>
      </div>
    </div>
    <div class="log-box" id="log" style="margin-top: 14px;"></div>
    <div class="link-list" id="links"></div>
  </section>

  <!-- 断点续传 -->
  <section class="card resume-section" id="resumeSection" style="display:none">
    <div class="card-header">
      <div>
        <h2>🔄 断点续传</h2>
        <p id="resumeDesc">检测到未完成的上传，可以继续</p>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost btn-xs" id="resumeRefresh">刷新状态</button>
        <button class="btn btn-ghost btn-xs" id="resumeDismiss" style="color:var(--muted)">忽略</button>
      </div>
    </div>
    <div id="resumeList"></div>
    <div style="margin-top:12px;">
      <label style="font-size:12px;color:var(--muted);">手动输入上传令牌</label>
      <div style="display:flex;gap:8px;margin-top:4px;">
        <input id="resumeTokenInput" placeholder="粘贴 upload token..." style="flex:1;padding:8px 12px;background:rgba(255,255,255,0.04);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:13px;font-family:monospace;" />
        <button class="btn btn-primary btn-xs" id="resumeManual" style="flex-shrink:0;">查询</button>
      </div>
    </div>
  </section>

  <section class="card">
    <div class="card-header">
      <div>
        <h2>文件列表</h2>
        <p id="filesSummary">加载中...</p>
      </div>
      <div class="btn-group">
        <button class="btn btn-secondary btn-xs" id="refreshFiles">刷新</button>
        <button class="btn btn-primary btn-xs" id="loadMoreFiles">加载更多</button>
      </div>
    </div>
    <div id="categoryTabs" style="display:flex;gap:6px;flex-wrap:wrap;padding:0 0 12px 0;border-bottom:1px solid var(--border);margin-bottom:0;">
      <button class="btn btn-xs cat-tab active" data-cat="">全部</button>
      <button class="btn btn-xs cat-tab" data-cat="video">🎬 视频</button>
      <button class="btn btn-xs cat-tab" data-cat="image">🖼️ 图片</button>
      <button class="btn btn-xs cat-tab" data-cat="audio">🎵 音频</button>
      <button class="btn btn-xs cat-tab" data-cat="archive">📦 压缩包</button>
      <button class="btn btn-xs cat-tab" data-cat="script">📜 脚本</button>
      <button class="btn btn-xs cat-tab" data-cat="document">📄 文档</button>
      <button class="btn btn-xs cat-tab" data-cat="other">📎 其他</button>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>文件</th>
            <th style="width:70px">分类</th>
            <th>大小</th>
            <th>上传</th>
            <th>到期</th>
            <th>剩余</th>
            <th style="min-width:320px">操作</th>
          </tr>
        </thead>
        <tbody id="filesBody"></tbody>
      </table>
    </div>
  </section>

  <script>
    const statusTotalEl = document.getElementById('statusTotal');
    const statusBreakdownEl = document.getElementById('statusBreakdown');
    const statusLimitEl = document.getElementById('statusLimit');
    const statusPercentEl = document.getElementById('statusPercent');
    const statusMaxFileEl = document.getElementById('statusMaxFile');
    const statusTtlEl = document.getElementById('statusTtl');
    const statusNoteEl = document.getElementById('statusNote');
    const usageBarEl = document.getElementById('usageBar');
    const refreshStatusBtn = document.getElementById('refreshStatus');
    const logEl = document.getElementById('log');
    const linksEl = document.getElementById('links');
    const groupInput = document.getElementById('groupId');
    const filesBody = document.getElementById('filesBody');
    const filesSummaryEl = document.getElementById('filesSummary');
    const refreshFilesBtn = document.getElementById('refreshFiles');
    const loadMoreFilesBtn = document.getElementById('loadMoreFiles');
    const fileInput = document.getElementById('files');
    const dropZone = document.getElementById('dropZone');
    const fileCountEl = document.getElementById('fileCount');
    const uploadBtn = document.getElementById('upload');
    const progressWrap = document.getElementById('progressWrap');
    const uploadProgressBar = document.getElementById('uploadProgressBar');
    const uploadProgressText = document.getElementById('uploadProgressText');
    const permanentCheckbox = document.getElementById('permanentUpload');
    const toR2Checkbox = document.getElementById('toR2Upload');
    const uploadCategorySelect = document.getElementById('uploadCategory');
    const categoryTabs = document.getElementById('categoryTabs');
    let filesCursor = null;
    let filesLoading = false;
    let loadedCount = 0;
    let uploading = false;
    let maxTotal = 0;
    let currentCategory = '';

    const toastEl = document.createElement('div');
    toastEl.className = 'toast';
    document.body.appendChild(toastEl);
    let toastTimer;
    function showToast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2000);
    }

    function updateFileCount() {
      const count = fileInput.files.length;
      fileCountEl.textContent = count ? '已选择 ' + count + ' 个文件' : '';
    }

    dropZone.addEventListener('click', function () { fileInput.click(); });
    dropZone.addEventListener('dragover', function (e) { e.preventDefault(); dropZone.classList.add('drag-over'); });
    dropZone.addEventListener('dragleave', function () { dropZone.classList.remove('drag-over'); });
    dropZone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      const dt = e.dataTransfer;
      if (dt && dt.files.length) {
        fileInput.files = dt.files;
        updateFileCount();
      }
    });
    fileInput.addEventListener('change', updateFileCount);
    var MAX_FILE_BYTES = 3006477107;

    // Simple HTML escape for browser-side use
    function escapeHtml(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    // ── Resume / localStorage helpers ────────────────────────────────────

    const LS_KEY = 'tm_uploads';
    const tokenDisplay = document.getElementById('tokenDisplay');
    const tokenCode = document.getElementById('tokenCode');
    const copyTokenBtn = document.getElementById('copyToken');
    const resumeSection = document.getElementById('resumeSection');
    const resumeList = document.getElementById('resumeList');
    const resumeDesc = document.getElementById('resumeDesc');
    const resumeTokenInput = document.getElementById('resumeTokenInput');
    const resumeManualBtn = document.getElementById('resumeManual');
    const resumeRefreshBtn = document.getElementById('resumeRefresh');
    const resumeDismissBtn = document.getElementById('resumeDismiss');

    function loadUploadStates() {
      try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch(_) { return {}; }
    }
    function saveUploadStates(states) {
      try { localStorage.setItem(LS_KEY, JSON.stringify(states)); } catch(_) {}
    }
    function saveUploadState(token, state) {
      const states = loadUploadStates();
      states[token] = { ...state, savedAt: Date.now() };
      saveUploadStates(states);
    }
    function removeUploadState(token) {
      const states = loadUploadStates();
      delete states[token];
      saveUploadStates(states);
    }

    // Token display + copy
    function showToken(token) {
      tokenCode.textContent = token;
      tokenDisplay.style.display = 'block';
    }
    function hideToken() {
      tokenDisplay.style.display = 'none';
    }
    copyTokenBtn.addEventListener('click', () => {
      const t = tokenCode.textContent;
      if (!t) return;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(t).then(() => showToast('令牌已复制')).catch(() => showToast(t));
      } else {
        // Mobile fallback: select and copy
        const range = document.createRange();
        range.selectNodeContents(tokenCode);
        const sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(range);
        try { document.execCommand('copy'); showToast('令牌已复制'); } catch(_) { showToast(t); }
        sel.removeAllRanges();
      }
    });

    function log(message) {
      logEl.textContent += message + "\\n";
    }

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes)) return '-';
      if (bytes === 0) return '0 B';
      const k = 1000;
      const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      const value = Math.round(bytes / Math.pow(k, i) * 100) / 100;
      return value + ' ' + sizes[i];
    }

    function formatRemaining(seconds) {
      if (!Number.isFinite(seconds)) return '未知';
      if (seconds <= 0) return '已过期';
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor((seconds % 86400) / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      if (days > 0) return days + '天' + hours + '小时';
      if (hours > 0) return hours + '小时' + minutes + '分钟';
      return minutes + '分钟';
    }

    function formatDuration(seconds) {
      if (!Number.isFinite(seconds)) return '-';
      if (seconds >= 86400) { const days = Math.round(seconds / 86400); return days + ' 天'; }
      const hours = Math.round(seconds / 3600);
      return hours + ' 小时';
    }

    function formatDate(value) {
      if (!value) return '-';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '-';
      return date.toLocaleString('zh-CN');
    }

    function copyText(text) {
      if (!text) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { showToast('已复制到剪贴板'); }).catch(function () { window.prompt('复制链接', text); });
      } else {
        window.prompt('复制链接', text);
      }
    }

    function clearFiles() {
      filesBody.textContent = '';
      filesCursor = null;
      loadedCount = 0;
    }

    function renderEmptyRow() {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7; td.dataset.label = ''; td.style.textAlign = 'center';
      td.style.padding = '40px'; td.style.color = 'var(--muted)';
      td.innerHTML = '&#128229;<div style="margin-top:8px;font-size:13px">暂无文件</div>';
      tr.appendChild(td);
      filesBody.appendChild(tr);
    }

    function renderFileRow(item) {
      const tr = document.createElement('tr');
      const nameTd = document.createElement('td');
      nameTd.dataset.label = '文件';
      const nameWrap = document.createElement('div');
      nameWrap.className = 'cell-name';
      if (item.viewUrl) {
        const link = document.createElement('a');
        link.href = item.viewUrl; link.target = '_blank'; link.textContent = item.filename; link.style.color = 'var(--accent)';
        nameWrap.appendChild(link);
      } else { nameWrap.textContent = item.filename; }
      if (item.permanent) {
        const permBadge = document.createElement('span');
        permBadge.className = 'badge'; permBadge.textContent = '♾️';
        permBadge.style.cssText = 'background:rgba(236,72,153,0.1);color:var(--accent);margin-left:6px;font-size:11px;';
        nameWrap.appendChild(permBadge);
      }
      const sub = document.createElement('div');
      sub.className = 'cell-sub'; sub.textContent = item.key;
      nameTd.appendChild(nameWrap); nameTd.appendChild(sub);

      const catTd = document.createElement('td');
      catTd.dataset.label = '分类';
      const catIcons = { video:'🎬', image:'🖼️', audio:'🎵', archive:'📦', script:'📜', document:'📄', other:'📎' };
      catTd.textContent = (catIcons[item.category] || '📎') + ' ';
      catTd.style.fontSize = '15px'; catTd.style.textAlign = 'center';

      const sizeTd = document.createElement('td');
      sizeTd.dataset.label = '大小'; sizeTd.textContent = formatBytes(item.size);

      const uploadedTd = document.createElement('td');
      uploadedTd.dataset.label = '上传'; uploadedTd.textContent = formatDate(item.uploadedAt);

      const expTd = document.createElement('td');
      expTd.dataset.label = '到期';
      expTd.textContent = item.expiresAt ? new Date(item.expiresAt).toLocaleString('zh-CN') : '-';
      if (item.expired) {
        const badge = document.createElement('span');
        badge.className = 'badge badge-danger'; badge.textContent = '已过期';
        expTd.appendChild(document.createElement('br')); expTd.appendChild(badge);
      }

      const remainingTd = document.createElement('td');
      remainingTd.dataset.label = '剩余';
      const remText = formatRemaining(item.remainingSeconds);
      let remBadge = '';
      if (item.remainingSeconds && item.remainingSeconds > 0) {
        if (item.remainingSeconds <= 86400) remBadge = 'badge-warning';
        else if (item.remainingSeconds <= 259200) remBadge = 'badge-info';
        else remBadge = 'badge-success';
      }
      remainingTd.innerHTML = remBadge ? '<span class="badge '+remBadge+'">'+remText+'</span>' : remText;

      const actionsTd = document.createElement('td');
      actionsTd.dataset.label = '操作';
      actionsTd.style.display = 'flex'; actionsTd.style.flexWrap = 'wrap'; actionsTd.style.gap = '4px';

      const b = (t, c, a, x = {}) => {
        const el = document.createElement('button');
        el.textContent = t; el.className = c; el.dataset.action = a;
        Object.entries(x).forEach(([k,v]) => { el.dataset[k] = v; });
        return el;
      };

      actionsTd.appendChild(b('预览','btn btn-outline btn-xs','view',{url:item.viewUrl||''}));
      actionsTd.firstChild.disabled = !item.viewUrl;
      actionsTd.appendChild(b('下载','btn btn-secondary btn-xs','download',{url:item.downloadUrl||''}));
      actionsTd.children[1].disabled = !item.downloadUrl;
      actionsTd.appendChild(b(item.shortUrl?'复制短链':'生成短链','btn btn-outline btn-xs',item.shortUrl?'copyShare':'shorten',{key:encodeURIComponent(item.key),url:item.shortUrl||''}));
      actionsTd.appendChild(b('直下','btn btn-outline btn-xs','copyDirect',{url:item.directDlUrl||''}));
      actionsTd.children[3].disabled = !item.directDlUrl;
      actionsTd.appendChild(b('分享页','btn btn-outline btn-xs','sharePage',{url:item.sharePageUrl||''}));
      actionsTd.children[4].disabled = !item.sharePageUrl;
      actionsTd.appendChild(b('复制直链','btn btn-outline btn-xs','copyDirect',{url:item.directUrl||''}));
      actionsTd.children[5].disabled = !item.directUrl;
      actionsTd.appendChild(b('+1天','btn btn-outline btn-xs','extend',{key:encodeURIComponent(item.key),days:'1'}));
      actionsTd.appendChild(b('+3天','btn btn-outline btn-xs','extend',{key:encodeURIComponent(item.key),days:'3'}));
      actionsTd.appendChild(b('+5天','btn btn-outline btn-xs','extend',{key:encodeURIComponent(item.key),days:'5'}));
      if (!item.permanent) {
        actionsTd.appendChild(b('♾️ 永久','btn btn-accent btn-xs','permanent',{key:encodeURIComponent(item.key)}));
      }
      actionsTd.appendChild(b('删除','btn btn-danger btn-xs','delete',{key:encodeURIComponent(item.key)}));

      tr.appendChild(nameTd); tr.appendChild(catTd); tr.appendChild(sizeTd); tr.appendChild(uploadedTd);
      tr.appendChild(expTd); tr.appendChild(remainingTd); tr.appendChild(actionsTd);
      filesBody.appendChild(tr);
    }

    async function loadFiles(reset) {
      if (filesLoading) return;
      filesLoading = true;
      if (reset) clearFiles();
      let url = filesCursor ? '/api/files?cursor=' + encodeURIComponent(filesCursor) : '/api/files';
      if (currentCategory) url += (url.includes('?') ? '&' : '?') + 'category=' + encodeURIComponent(currentCategory);
      const res = await fetch(url);
      if (!res.ok) { filesLoading = false; filesSummaryEl.textContent = '加载失败 (' + res.status + ')'; return; }
      const data = await res.json();
      if (!data.items.length && loadedCount === 0) { renderEmptyRow(); }
      else { data.items.forEach(renderFileRow); loadedCount += data.items.length; }
      filesCursor = data.cursor || null;
      loadMoreFilesBtn.disabled = !data.hasMore;
      loadMoreFilesBtn.style.display = data.hasMore ? '' : 'none';
      filesSummaryEl.textContent = loadedCount ? ('共 ' + loadedCount + ' 个文件') : '暂无文件';
      filesLoading = false;
    }

    // ── Two-tap delete confirmation (no window.confirm — Brave/phone compatible) ──
    let pendingDeleteKey = null;
    let pendingDeleteBtn = null;
    let pendingDeleteTimer = null;

    function clearPendingDelete() {
      if (pendingDeleteBtn) {
        pendingDeleteBtn.textContent = '删除';
        pendingDeleteBtn.classList.remove('btn-delete-confirm');
        pendingDeleteBtn = null;
      }
      pendingDeleteKey = null;
      if (pendingDeleteTimer) { clearTimeout(pendingDeleteTimer); pendingDeleteTimer = null; }
    }

    // Click anywhere on the page clears pending delete
    document.addEventListener('click', function(e) {
      if (pendingDeleteBtn && !pendingDeleteBtn.contains(e.target)) {
        clearPendingDelete();
      }
    });

    filesBody.addEventListener('click', async (event) => {
      const btn = event.target.closest('button');
      if (!btn) { clearPendingDelete(); return; }
      const action = btn.dataset.action;

      // Clicking any non-delete button clears pending delete
      if (action !== 'delete' && pendingDeleteBtn && btn !== pendingDeleteBtn) {
        clearPendingDelete();
      }

      if (action === 'view' || action === 'download') {
        const url = btn.dataset.url; if (url) window.open(url, '_blank'); return;
      }
      if (action === 'copyShare' || action === 'copyDirect') { copyText(btn.dataset.url || ''); return; }
      if (action === 'sharePage') { const url = btn.dataset.url; if (url) window.open(url, '_blank'); return; }
      if (action === 'shorten') {
        const key = decodeURIComponent(btn.dataset.key || '');
        const res = await fetch('/api/files/shorten', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({key}) });
        if (res.ok) { showToast('短链已生成'); await loadFiles(true); }
        else showToast('操作失败 (' + res.status + ')');
        return;
      }
      if (action === 'extend') {
        const key = decodeURIComponent(btn.dataset.key || '');
        const days = Number(btn.dataset.days || 0);
        const res = await fetch('/api/files/extend', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({key,days}) });
        if (res.ok) { showToast('已延期 ' + days + ' 天'); await loadFiles(true); }
        else showToast('操作失败 (' + res.status + ')');
        return;
      }
      if (action === 'permanent') {
        const key = decodeURIComponent(btn.dataset.key || '');
        const res = await fetch('/api/files/permanent', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({key}) });
        if (res.ok) { await loadFiles(true); showToast('已设为永久保留 ♾️'); }
        else showToast('操作失败 (' + res.status + ')');
        return;
      }
      if (action === 'delete') {
        const key = decodeURIComponent(btn.dataset.key || '');
        // Two-tap confirmation: first tap arms, second tap fires
        if (pendingDeleteKey !== key) {
          clearPendingDelete();
          pendingDeleteKey = key;
          pendingDeleteBtn = btn;
          btn.textContent = '确认删除?';
          btn.classList.add('btn-delete-confirm');
          pendingDeleteTimer = setTimeout(clearPendingDelete, 3000);
          return;
        }
        // Second tap — execute
        clearPendingDelete();
        btn.disabled = true;
        const res = await fetch('/api/files/delete', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({key}) });
        if (res.ok) {
          showToast('已删除');
          await loadFiles(true);
          await refreshStatus();
        } else {
          showToast('删除失败 (' + res.status + ')');
          btn.disabled = false;
        }
      }
    });

    function addLinkItem(label, url) {
      if (!url) return;
      const row = document.createElement('div'); row.className = 'link-item';
      const anchor = document.createElement('a');
      anchor.href = url; anchor.target = '_blank'; anchor.textContent = label;
      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn btn-outline btn-xs'; copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', () => copyText(url));
      row.appendChild(anchor); row.appendChild(copyBtn);
      linksEl.appendChild(row);
    }

    async function refreshStatus() {
      try {
      const res = await fetch('/api/status');
      if (!res.ok) { statusNoteEl.textContent = '状态请求失败 (' + res.status + ')'; return; }
      const data = await res.json();
      const used = data.totalBytes;
      const reserved = data.reservedBytes || 0;
      const total = used + reserved;
      const maxTotalBytes = data.maxTotalBytes || 0;
      maxTotal = maxTotalBytes;
      MAX_FILE_BYTES = data.maxFileBytes || 3006477107;
      const percent = maxTotalBytes ? Math.min(100, Math.round(total / maxTotalBytes * 100)) : 0;
      statusTotalEl.textContent = formatBytes(total);
      statusBreakdownEl.textContent = '已用 ' + formatBytes(used) + ' · 预留 ' + formatBytes(reserved);
      statusLimitEl.textContent = formatBytes(maxTotalBytes);
      statusPercentEl.textContent = percent + '%';
      statusMaxFileEl.textContent = formatBytes(MAX_FILE_BYTES);
      statusTtlEl.textContent = '保留 ' + formatDuration(data.mediaTtlSeconds);
      usageBarEl.style.width = percent + '%';
      statusNoteEl.textContent = percent + '% · 最大单文件 ' + formatBytes(MAX_FILE_BYTES);
      // Update header
      var hf = document.getElementById('headerMaxFile');
      var ht = document.getElementById('headerMaxTotal');
      var htl = document.getElementById('headerTtl');
      if (hf) hf.textContent = formatBytes(MAX_FILE_BYTES);
      if (ht) ht.textContent = formatBytes(maxTotalBytes);
      if (htl) htl.textContent = formatDuration(data.mediaTtlSeconds);
      } catch(e) { statusNoteEl.textContent = '状态加载异常: ' + e.message; }
    }

    async function startUpload(file, groupId) {
      const permanent = permanentCheckbox.checked;
      const category = uploadCategorySelect.value;
      const res = await fetch('/api/uploads/start', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({filename:file.name,size:file.size,contentType:file.type,groupId,permanent,category,toR2:toR2Checkbox.checked}) });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    }
    async function uploadPart(uploadToken, key, uploadId, partNumber, chunk, retries = 3) {
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const params = 'uploadToken='+encodeURIComponent(uploadToken)+'&key='+encodeURIComponent(key)+'&uploadId='+encodeURIComponent(uploadId)+'&partNumber='+partNumber;
          const res = await fetch('/api/uploads/part?'+params, { method:'POST', body:chunk });
          if (!res.ok) throw new Error(await res.text());
          return await res.json();
        } catch (e) {
          if (attempt < retries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 8000);
            log('分片 ' + partNumber + ' 失败，' + (delay/1000) + '秒后重试(' + (attempt+1) + '/' + retries + '): ' + e.message);
            await new Promise(r => setTimeout(r, delay));
          } else {
            throw e;
          }
        }
      }
    }
    async function completeUpload(uploadToken, parts) {
      const res = await fetch('/api/uploads/complete', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({uploadToken,parts}) });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    }
    async function uploadFile(file, groupId, bytesOffset) {
      const start = await startUpload(file, groupId);
      const uploadToken = start.uploadToken;
      const partSize = start.partSize;
      const totalParts = Math.ceil(file.size / partSize);
      const parts = [];
      let uploadedBytes = 0;
      const CONCURRENT = 3;
      const tasks = [];

      // Show token for possible resume
      showToken(uploadToken);
      log('令牌: ' + uploadToken + '（可用于续传）');

      // Save initial state
      saveUploadState(uploadToken, {
        key: start.key, groupId: start.groupId || groupId,
        filename: file.name, size: file.size, totalParts,
        partSize, completedParts: [], bytesOffset
      });

      for (let pn = 1; pn <= totalParts; pn++) {
        tasks.push({ partNumber: pn, chunk: file.slice((pn-1)*partSize, Math.min(pn*partSize, file.size)) });
      }
      for (let i = 0; i < tasks.length; i += CONCURRENT) {
        const batch = tasks.slice(i, i + CONCURRENT);
        const results = await Promise.all(batch.map((t) =>
          uploadPart(uploadToken, start.key, start.uploadId, t.partNumber, t.chunk).then((r) => {
            uploadedBytes += t.chunk.size;
            const overall = bytesOffset + uploadedBytes;
            const pct = maxTotal > 0 ? Math.round(overall / maxTotal * 100) : 0;
            uploadProgressBar.style.width = pct + '%';
            uploadProgressText.textContent = file.name + ' : ' + formatBytes(overall) + ' / ' + formatBytes(maxTotal) + ' (' + pct + '%)';
            return r;
          })
        ));
        parts.push(...results);

        // Save progress after each batch (enables resume)
        const doneParts = tasks.slice(0, i + CONCURRENT).map(t => t.partNumber);
        saveUploadState(uploadToken, {
          key: start.key, groupId: start.groupId || groupId,
          filename: file.name, size: file.size, totalParts,
          partSize, completedParts: doneParts, bytesOffset
        });

        log('分片 ' + (i+1) + '-' + Math.min(i+CONCURRENT,totalParts) + '/' + totalParts + ' : ' + file.name);
      }
      const sortedParts = parts.sort((a,b) => a.partNumber-b.partNumber).map((p) => ({ partNumber:p.partNumber, etag:p.etag }));
      const complete = await completeUpload(uploadToken, sortedParts);

      // Upload complete — clear saved state
      removeUploadState(uploadToken);
      hideToken();

      return { ...complete, groupId: start.groupId, size: file.size };
    }

    uploadBtn.addEventListener('click', async (event) => {
      event.preventDefault();
      if (uploading) return;
      const files = Array.from(fileInput.files);
      if (!files.length) { log('请选择文件。'); return; }
      for (const f of files) { if (f.size>MAX_FILE_BYTES) { log('文件 '+f.name+' 超过单文件大小限制（'+formatBytes(MAX_FILE_BYTES)+'）'); return; } }
      uploading = true; uploadBtn.disabled = true; uploadBtn.textContent = '上传中...';
      linksEl.textContent = ''; logEl.textContent = '';
      progressWrap.classList.add('active');
      uploadProgressBar.style.width = '0%'; uploadProgressText.textContent = '准备上传...';
      // 防止手机锁屏导致上传中断
      let wakeLock = null;
      try { wakeLock = await navigator.wakeLock.request('screen'); log('屏幕常亮已开启'); } catch (_) {}
      let groupId = groupInput.value.trim();
      let totalUploaded = 0;
      try {
        for (const file of files) {
          log('开始上传：' + file.name);
          const result = await uploadFile(file, groupId || undefined, totalUploaded);
          totalUploaded += result.size;
          if (!groupId) { groupId = result.groupId; groupInput.value = groupId; }
          log('上传完成：' + file.name);
          addLinkItem('预览: ' + file.name, result.viewUrl);
          addLinkItem('下载: ' + file.name, result.downloadUrl || result.mediaUrl);
          addLinkItem('短链: ' + file.name, result.shortUrl);
          addLinkItem('直下: ' + file.name, result.directDlUrl);
          addLinkItem('分享: ' + file.name, result.sharePageUrl);
          if (result.r2Url) addLinkItem('🖼 图床: ' + file.name, result.r2Url);
        }
        await refreshStatus();
        await loadFiles(true);
      } catch (err) { log('上传失败：' + (err.message || '未知错误')); }
      finally {
        if (wakeLock) { try { await wakeLock.release(); } catch (_) {} }
        uploading = false; uploadBtn.disabled = false; uploadBtn.textContent = '开始上传';
        setTimeout(function () { progressWrap.classList.remove('active'); }, 1500);
      }
    });

    // ── Resume upload logic ─────────────────────────────────────────────

    async function fetchUploadStatus(token) {
      const res = await fetch('/api/uploads/status?uploadToken=' + encodeURIComponent(token));
      if (!res.ok) throw new Error('查询失败: ' + res.status);
      return res.json();
    }

    function renderResumeList() {
      const states = loadUploadStates();
      const tokens = Object.keys(states);
      if (!tokens.length) {
        resumeSection.style.display = 'none';
        return;
      }
      resumeSection.style.display = 'block';
      resumeDesc.textContent = tokens.length + ' 个未完成的上传';

      let html = '';
      for (const token of tokens) {
        const s = states[token];
        const pct = s.totalParts > 0 ? Math.round(s.completedParts.length / s.totalParts * 100) : 0;
        // Filter out completedParts that exceed totalParts (from old state)
        const realCompleted = s.completedParts.filter(pn => pn <= s.totalParts);
        html += '<div class="resume-item">' +
          '<div class="resume-info">' +
            '<div class="resume-name">' + escapeHtml(s.filename || s.key) + '</div>' +
            '<div class="resume-meta">' +
              '<span>' + formatBytes(s.size) + '</span>' +
              '<span>' + realCompleted.length + '/' + s.totalParts + ' 分片</span>' +
              '<span>' + pct + '%</span>' +
            '</div>' +
          '</div>' +
          '<div class="resume-bar-wrap"><div class="resume-bar-inner" style="width:' + pct + '%"></div></div>' +
          '<div style="display:flex;gap:6px;flex-shrink:0;">' +
            '<button class="btn btn-primary btn-xs resume-btn" data-token="' + escapeHtml(token) + '">继续上传</button>' +
            '<button class="btn btn-ghost btn-xs resume-discard" data-token="' + escapeHtml(token) + '" style="color:var(--muted);font-size:11px;">丢弃</button>' +
          '</div>' +
        '</div>';
      }
      resumeList.innerHTML = html;

      // Bind buttons
      resumeList.querySelectorAll('.resume-btn').forEach(btn => {
        btn.addEventListener('click', () => resumeUpload(btn.dataset.token));
      });
      resumeList.querySelectorAll('.resume-discard').forEach(btn => {
        btn.addEventListener('click', () => {
          removeUploadState(btn.dataset.token);
          renderResumeList();
          showToast('已丢弃');
        });
      });
    }

    async function resumeUpload(token) {
      const states = loadUploadStates();
      const localState = states[token];
      if (!localState) { showToast('未找到上传状态'); return; }

      // Query server for actual uploaded parts (more reliable than localStorage)
      let serverStatus;
      try {
        serverStatus = await fetchUploadStatus(token);
      } catch (e) {
        log('查询服务端状态失败: ' + e.message + '，使用本地记录');
        serverStatus = null;
      }

      // Determine which parts need uploading
      // Use server state when available (more accurate), fall back to localStorage
      const uploadedParts = serverStatus
        ? serverStatus.uploadedParts
        : localState.completedParts.filter(pn => pn <= localState.totalParts);

      const totalParts = serverStatus ? serverStatus.totalParts : localState.totalParts;
      const partSize = serverStatus ? serverStatus.partSize : localState.partSize;
      const missingParts = [];
      for (let pn = 1; pn <= totalParts; pn++) {
        if (!uploadedParts.includes(pn)) missingParts.push(pn);
      }

      if (!missingParts.length) {
        // All parts uploaded — just complete
        log('所有分片已上传，正在完成...');
        try {
          const complete = await completeUpload(token, []);
          log('上传完成！');
          removeUploadState(token);
          hideToken();
          renderResumeList();
          await refreshStatus();
          await loadFiles(true);
        } catch (e) { log('完成失败: ' + e.message); }
        return;
      }

      log('续传: ' + localState.filename + ' (' + uploadedParts.length + '/' + totalParts + ' 已传, 需补 ' + missingParts.length + ' 个分片)');

      // We need the original file to re-upload missing chunks
      // Ask user to re-select the file
      log('⚠️ 需要重新选择相同的文件来续传');
      showToast('请重新选择相同的文件');

      // Trigger file input — we'll need the file object
      // Store the resume context
      window._resumeCtx = {
        token, key: localState.key, groupId: localState.groupId,
        filename: localState.filename, size: localState.size,
        totalParts, partSize, uploadedParts, missingParts
      };

      // Create a one-time handler for file selection
      const resumeHandler = function(e) {
        const files = Array.from(fileInput.files);
        const file = files.find(f => f.name === window._resumeCtx.filename && f.size === window._resumeCtx.size);
        if (!file) {
          showToast('未找到匹配文件: ' + window._resumeCtx.filename + ' (' + formatBytes(window._resumeCtx.size) + ')');
          fileInput.removeEventListener('change', resumeHandler);
          return;
        }
        fileInput.removeEventListener('change', resumeHandler);
        doResumeUpload(file);
      };
      fileInput.addEventListener('change', resumeHandler);
      fileInput.click();
    }

    async function doResumeUpload(file) {
      const ctx = window._resumeCtx;
      if (!ctx) return;
      window._resumeCtx = null;

      if (uploading) return;
      uploading = true; uploadBtn.disabled = true; uploadBtn.textContent = '续传中...';
      progressWrap.classList.add('active');
      uploadProgressBar.style.width = '0%';
      uploadProgressText.textContent = '续传: ' + file.name;

      let wakeLock = null;
      try { wakeLock = await navigator.wakeLock.request('screen'); } catch (_) {}

      try {
        const { token, key, groupId, totalParts, partSize, uploadedParts, missingParts } = ctx;

        showToken(token);
        const uploadedBytes = uploadedParts.length * partSize;

        // Upload only missing parts, one batch at a time
        const CONCURRENT = 3;
        const results = [];
        for (let i = 0; i < missingParts.length; i += CONCURRENT) {
          const batch = missingParts.slice(i, i + CONCURRENT);
          const batchResults = await Promise.all(batch.map(pn => {
            const start = (pn - 1) * partSize;
            const end = Math.min(pn * partSize, file.size);
            const chunk = file.slice(start, end);
            return uploadPart(token, key, token, pn, chunk).then(r => {
              uploadedBytes += chunk.size;
              const pct = maxTotal > 0 ? Math.round((uploadedBytes + (uploadedParts.length * partSize)) / maxTotal * 100) : 0;
              uploadProgressBar.style.width = pct + '%';
              uploadProgressText.textContent = '续传 ' + file.name + ' : ' + formatBytes(uploadedBytes) + ' / ' + formatBytes(file.size);
              return r;
            });
          }));
          results.push(...batchResults);

          // Update saved state
          const doneParts = [...uploadedParts, ...missingParts.slice(0, i + CONCURRENT)];
          saveUploadState(token, {
            key, groupId, filename: file.name, size: file.size,
            totalParts, partSize, completedParts: doneParts, bytesOffset: 0
          });

          log('续传分片 ' + (uploadedParts.length + i + 1) + '-' + (uploadedParts.length + Math.min(i + CONCURRENT, missingParts.length)) + '/' + totalParts);
        }

        // Complete upload — send all part numbers
        const allParts = [];
        for (let pn = 1; pn <= totalParts; pn++) {
          allParts.push({ partNumber: pn, etag: 'resume' });
        }
        const complete = await completeUpload(token, allParts);
        removeUploadState(token);
        hideToken();
        log('续传完成: ' + file.name);
        showToast('续传完成！');

        addLinkItem('预览: ' + file.name, complete.viewUrl);
        addLinkItem('下载: ' + file.name, complete.downloadUrl || complete.mediaUrl);
        if (complete.shortUrl) addLinkItem('短链: ' + file.name, complete.shortUrl);

        await refreshStatus();
        await loadFiles(true);
        renderResumeList();
      } catch (err) {
        log('续传失败: ' + (err.message || '未知错误，可刷新页面重试'));
        // Keep saved state for retry
      } finally {
        if (wakeLock) { try { await wakeLock.release(); } catch (_) {} }
        uploading = false; uploadBtn.disabled = false; uploadBtn.textContent = '开始上传';
        setTimeout(function () { progressWrap.classList.remove('active'); }, 1500);
      }
    }

    // Manual token resume
    resumeManualBtn.addEventListener('click', async () => {
      const token = resumeTokenInput.value.trim();
      if (!token) { showToast('请输入上传令牌'); return; }
      try {
        const status = await fetchUploadStatus(token);
        // Save to localStorage so it shows in the list
        saveUploadState(token, {
          key: status.key, groupId: status.groupId,
          filename: status.originalName, size: status.size,
          totalParts: status.totalParts, partSize: status.partSize,
          completedParts: status.uploadedParts, bytesOffset: 0
        });
        resumeTokenInput.value = '';
        renderResumeList();
        showToast('已添加: ' + status.originalName);

        // Auto-trigger resume
        resumeUpload(token);
      } catch (e) {
        showToast('查询失败: ' + e.message + '（令牌可能已过期）');
      }
    });

    resumeRefreshBtn.addEventListener('click', renderResumeList);
    resumeDismissBtn.addEventListener('click', () => {
      resumeSection.style.display = 'none';
    });

    // ── Page init ───────────────────────────────────────────────────────

    // Category filter tabs
    categoryTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.cat-tab');
      if (!btn) return;
      currentCategory = btn.dataset.cat || '';
      categoryTabs.querySelectorAll('.cat-tab').forEach(b => b.classList.toggle('active', b === btn));
      loadFiles(true);
    });

    refreshStatus();
    loadFiles(true);
    renderResumeList();
    refreshFilesBtn.addEventListener('click', () => loadFiles(true));
    loadMoreFilesBtn.addEventListener('click', () => loadFiles(false));
    refreshStatusBtn.addEventListener('click', refreshStatus);
  </script>`;

  return adminShell({ title: "Temp Media · 管理", active: "files", body });
}

// ── Admin page: R2 图床文件（网格缩略图 / 列表 / 排序 / 正则搜索 / 分页） ──
function r2Page() {
  const body = `
  <h1>🖼 图床文件 (R2)</h1>
  <p style="color:var(--muted);font-size:13px;margin:-4px 0 14px;">点击缩略图或"复制URL"即可复制 img.kkinto.com 地址</p>
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;">
    <input id="r2Search" placeholder="搜索文件名(支持正则)" style="padding:6px 10px;background:rgba(255,255,255,0.04);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:13px;width:190px;" />
    <select id="r2Sort" style="padding:6px 8px;background:rgba(255,255,255,0.04);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:13px;">
      <option value="time-desc">最新优先</option>
      <option value="time-asc">最旧优先</option>
      <option value="name-asc">名称 A→Z</option>
      <option value="name-desc">名称 Z→A</option>
    </select>
    <button class="btn btn-ghost btn-xs" id="r2ViewGrid">&#128444; 网格</button>
    <button class="btn btn-ghost btn-xs" id="r2ViewList">&#128220; 列表</button>
    <button class="btn btn-ghost btn-xs" id="r2Refresh">刷新</button>
    <span id="r2Count" style="font-size:12px;color:var(--muted);"></span>
  </div>
  <div class="card" style="padding:0;overflow:hidden;">
    <div id="r2FileList" style="font-size:13px;">加载中...</div>
  </div>
  <div id="r2MoreWrap" style="margin-top:12px;text-align:center;display:none;">
    <button class="btn btn-ghost btn-xs" id="r2LoadMore">显示更多</button>
  </div>
  <style>
    .r2-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;padding:12px;}
    .r2-item{background:var(--surface);border:1px solid var(--border);border-radius:10px;overflow:hidden;cursor:pointer;transition:border-color .15s;}
    .r2-item:hover{border-color:var(--accent);}
    .r2-item img{width:100%;height:104px;object-fit:cover;display:block;background:#222;}
    .r2-item .r2-name{font-size:11px;padding:5px 7px;word-break:break-all;color:var(--muted);line-height:1.35;max-height:30px;overflow:hidden;}
    .r2-item .r2-actions{display:flex;}
    .r2-item .r2-actions button{flex:1;border:none;background:rgba(255,255,255,0.05);color:var(--text);font-size:11px;padding:5px 0;cursor:pointer;}
    .r2-item .r2-actions button:hover{background:rgba(255,255,255,0.12);}
  </style>
  <script>
    let r2AllFiles = [];
    let r2Filtered = [];
    let r2Shown = 0;
    let r2View = 'grid';
    const R2_PAGE_SIZE = 24;

    function r2SortFiles(files) {
      const mode = document.getElementById('r2Sort').value;
      const arr = files.slice();
      if (mode === 'time-desc') arr.sort(function (a, b) { return String(b.modified || '').localeCompare(String(a.modified || '')); });
      else if (mode === 'time-asc') arr.sort(function (a, b) { return String(a.modified || '').localeCompare(String(b.modified || '')); });
      else if (mode === 'name-asc') arr.sort(function (a, b) { return a.key.localeCompare(b.key); });
      else arr.sort(function (a, b) { return b.key.localeCompare(a.key); });
      return arr;
    }

    function r2ApplyFilter() {
      const q = document.getElementById('r2Search').value.trim();
      let list = r2SortFiles(r2AllFiles);
      if (q) {
        try {
          const re = new RegExp(q, 'i');
          list = list.filter(function (f) { return re.test(f.key) || re.test(f.key.split('/').pop()); });
        } catch (_e) {
          const lower = q.toLowerCase();
          list = list.filter(function (f) { return f.key.toLowerCase().indexOf(lower) >= 0; });
        }
      }
      r2Filtered = list;
      r2Shown = 0;
      document.getElementById('r2FileList').innerHTML = '';
      r2RenderMore();
    }

    function r2CopyUrl(url, btn) {
      copyText(url);
      if (btn) { const t = btn.textContent; btn.textContent = '✓ 已复制'; setTimeout(function () { btn.textContent = t; }, 1200); }
    }

    function r2RenderMore() {
      const el = document.getElementById('r2FileList');
      const next = Math.min(r2Shown + R2_PAGE_SIZE, r2Filtered.length);
      let html = '';
      if (r2View === 'grid') {
        html += '<div class="r2-grid">';
        for (let i = r2Shown; i < next; i++) {
          const f = r2Filtered[i];
          const name = f.key.split('/').pop();
          const isImg = /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i.test(name);
          html += '<div class="r2-item" data-url="' + f.url + '">' +
            (isImg
              ? '<img src="' + f.url + '" loading="lazy" alt="" onerror="this.style.display=\'none\'" />'
              : '<div style="height:104px;display:flex;align-items:center;justify-content:center;font-size:28px;background:#222;">&#128196;</div>') +
            '<div class="r2-name">' + escapeHtml(name) + '</div>' +
            '<div class="r2-actions"><button class="r2-copy">复制URL</button><button class="r2-preview">预览</button></div>' +
            '</div>';
        }
        html += '</div>';
      } else {
        for (let i = r2Shown; i < next; i++) {
          const f = r2Filtered[i];
          const name = f.key.split('/').pop();
          const size = formatBytes(f.size);
          const time = f.modified ? f.modified.replace('T', ' ').slice(0, 16) : '';
          html += '<div class="r2-file" data-url="' + f.url + '" style="display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--border);flex-wrap:wrap;">' +
            '<span style="flex:1;min-width:180px;word-break:break-all;">' + escapeHtml(name) +
            ' <span style="color:var(--muted);font-size:11px;">' + size + ' · ' + time + '</span></span>' +
            '<button class="btn btn-outline btn-xs r2-copy">复制URL</button>' +
            '<a class="btn btn-outline btn-xs" href="' + f.url + '" target="_blank">预览</a>' +
            '</div>';
        }
      }
      el.innerHTML += html;
      r2Shown = next;
      const total = r2Filtered.length;
      document.getElementById('r2MoreWrap').style.display = r2Shown < total ? 'block' : 'none';
      document.getElementById('r2Count').textContent = '显示 ' + r2Shown + ' / ' + total;
      el.querySelectorAll('.r2-copy').forEach(function (btn) {
        btn.addEventListener('click', function (e) { e.stopPropagation(); r2CopyUrl(btn.closest('.r2-item,.r2-file').getAttribute('data-url'), btn); });
      });
      el.querySelectorAll('.r2-item').forEach(function (item) {
        item.addEventListener('click', function () { r2CopyUrl(item.getAttribute('data-url')); });
        item.querySelector('.r2-preview').addEventListener('click', function (e) { e.stopPropagation(); window.open(item.getAttribute('data-url'), '_blank'); });
      });
    }

    async function loadR2Files() {
      const el = document.getElementById('r2FileList');
      el.innerHTML = '<div style="padding:14px;color:var(--muted);">加载中...</div>';
      try {
        const res = await fetch('/api/r2-files');
        const data = await res.json();
        if (!data.enabled) { el.innerHTML = '<div style="padding:14px;color:var(--muted);">R2 图床未启用（服务端未配置 R2_API_TOKEN）</div>'; return; }
        if (!data.files.length) { el.innerHTML = '<div style="padding:14px;color:var(--muted);">暂无图床文件（上传时勾选"同步图床"即可添加）</div>'; return; }
        r2AllFiles = data.files;
        r2ApplyFilter();
      } catch (e) {
        el.innerHTML = '<div style="padding:14px;color:var(--error);">加载失败: ' + escapeHtml(e.message) + '</div>';
      }
    }
    document.getElementById('r2Refresh').addEventListener('click', loadR2Files);
    document.getElementById('r2Search').addEventListener('input', r2ApplyFilter);
    document.getElementById('r2Sort').addEventListener('change', r2ApplyFilter);
    document.getElementById('r2LoadMore').addEventListener('click', r2RenderMore);
    document.getElementById('r2ViewGrid').addEventListener('click', function () { r2View = 'grid'; r2Shown = 0; document.getElementById('r2FileList').innerHTML = ''; r2RenderMore(); });
    document.getElementById('r2ViewList').addEventListener('click', function () { r2View = 'list'; r2Shown = 0; document.getElementById('r2FileList').innerHTML = ''; r2RenderMore(); });
    loadR2Files();
  </script>`;
  return adminShell({ title: "Temp Media · 图床文件", active: "r2", body });
}

// ── Stats page ─────────────────────────────────────────────────────────────
function statsPage() {
  const body = `
  <div class="page-header">
    <h1>存储统计</h1>
    <div class="sub">全量扫描 R2 Bucket，数据每 60 秒缓存</div>
  </div>
  <div class="page-body">

  <section class="card">
    <div class="card-header">
      <div>
        <h2>存储概览</h2>
        <p>文件数量与空间使用</p>
      </div>
      <button class="btn btn-secondary btn-xs" id="refreshStats">刷新</button>
    </div>
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-icon">&#128196;</div>
        <div class="stat-label">文件总数</div>
        <div class="stat-value" id="statFileCount">-</div>
        <div class="stat-sub" id="statLatestUpload"></div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">&#128230;</div>
        <div class="stat-label">已占用空间</div>
        <div class="stat-value" id="statTotalBytes">-</div>
        <div class="stat-sub" id="statTotalBreakdown"></div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">&#127758;</div>
        <div class="stat-label">空间上限</div>
        <div class="stat-value" id="statMaxBytes">-</div>
        <div class="stat-sub" id="statUsagePercent"></div>
      </div>
    </div>
    <div class="progress-strip">
      <div class="progress-header">
        <span>使用进度</span>
        <span style="font-size:12px;color:var(--muted)" id="statPercentLabel"></span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" id="statsUsageBar"></div>
      </div>
    </div>
  </section>

  <section class="card">
    <div class="card-header">
      <div>
        <h2>到期统计</h2>
        <p>未来 1 / 3 / 7 天内到期的文件数量</p>
      </div>
    </div>
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-icon">&#10060;</div>
        <div class="stat-label">已过期</div>
        <div class="stat-value" id="statExpired" style="color:var(--danger)">-</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">&#9200;</div>
        <div class="stat-label">1 天内到期</div>
        <div class="stat-value" id="statExpiring1d" style="color:var(--warning)">-</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">&#128197;</div>
        <div class="stat-label">3 天内到期</div>
        <div class="stat-value" id="statExpiring3d" style="color:var(--warning)">-</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">&#128198;</div>
        <div class="stat-label">7 天内到期</div>
        <div class="stat-value" id="statExpiring7d" style="color:var(--muted)">-</div>
      </div>
    </div>
    <div style="margin-top:16px;font-size:13px;color:var(--muted)" id="statNextExpiry"></div>
  </section>

  <script>
    const refreshStatsBtn = document.getElementById('refreshStats');
    const statFileCountEl = document.getElementById('statFileCount');
    const statLatestUploadEl = document.getElementById('statLatestUpload');
    const statTotalBytesEl = document.getElementById('statTotalBytes');
    const statTotalBreakdownEl = document.getElementById('statTotalBreakdown');
    const statMaxBytesEl = document.getElementById('statMaxBytes');
    const statUsagePercentEl = document.getElementById('statUsagePercent');
    const statPercentLabel = document.getElementById('statPercentLabel');
    const statsUsageBarEl = document.getElementById('statsUsageBar');
    const statExpiredEl = document.getElementById('statExpired');
    const statExpiring1dEl = document.getElementById('statExpiring1d');
    const statExpiring3dEl = document.getElementById('statExpiring3d');
    const statExpiring7dEl = document.getElementById('statExpiring7d');
    const statNextExpiryEl = document.getElementById('statNextExpiry');

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes)) return '-';
      if (bytes === 0) return '0 B';
      const k = 1000; const sizes = ['B','KB','MB','GB','TB'];
      const i = Math.floor(Math.log(bytes)/Math.log(k));
      return Math.round(bytes/Math.pow(k,i)*100)/100 + ' ' + sizes[i];
    }
    function formatDate(value) {
      if (!value) return '-';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '-';
      return date.toLocaleString('zh-CN');
    }
    async function loadStats() {
      try {
      const res = await fetch('/api/stats');
      if (!res.ok) { statNextExpiryEl.textContent = '请求失败 (' + res.status + ')'; statFileCountEl.textContent = 'ERR'; return; }
      const data = await res.json();
      const total = (data.usedBytes||0) + (data.reservedBytes||0);
      const maxTotal = data.maxTotalBytes || 0;
      const percent = maxTotal ? Math.min(100, Math.round(total/maxTotal*100)) : 0;
      statFileCountEl.textContent = data.fileCount || 0;
      statLatestUploadEl.textContent = data.latestUploadAt ? '最近: ' + formatDate(data.latestUploadAt) : '';
      statTotalBytesEl.textContent = formatBytes(data.totalBytes||0);
      statTotalBreakdownEl.textContent = '实际 ' + formatBytes(data.totalBytes||0);
      statMaxBytesEl.textContent = formatBytes(maxTotal);
      statUsagePercentEl.textContent = percent + '%';
      statPercentLabel.textContent = percent + '%';
      statsUsageBarEl.style.width = percent + '%';
      statExpiredEl.textContent = data.expiredCount || 0;
      statExpiring1dEl.textContent = data.expiring1d || 0;
      statExpiring3dEl.textContent = data.expiring3d || 0;
      statExpiring7dEl.textContent = data.expiring7d || 0;
      statNextExpiryEl.textContent = data.nextExpiryAt ? ('最近到期时间：' + formatDate(data.nextExpiryAt)) : '暂无即将到期的文件';
      } catch(e) { statNextExpiryEl.textContent = '异常: ' + e.message; }
    }
    loadStats();
    refreshStatsBtn.addEventListener('click', loadStats);
  </script>`;

  return adminShell({ title: "Temp Media · 统计", active: "stats", body });
}

// ── View / media page ──────────────────────────────────────────────────────
function viewPage({ mediaUrl, downloadUrl, name, contentType, isPlaylist, isImage, isAudio, isMedia, size }) {
  const hlsScript = isPlaylist
    ? `<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.8/dist/hls.min.js"></script>
  <script>
    (function () {
      var video = document.getElementById('player');
      var notice = document.getElementById('notice');
      var mediaUrl = ${JSON.stringify(mediaUrl)};
      if (window.Hls && window.Hls.isSupported()) {
        var hls = new window.Hls();
        hls.loadSource(mediaUrl);
        hls.attachMedia(video);
        return;
      }
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = mediaUrl;
        return;
      }
      if (notice) { notice.textContent = 'Your browser does not support HLS playback.'; }
    })();
  </script>`
    : "";
  const sizeText = size ? formatBytes(size) : "";

  return `<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(name)}</title>
  <style>
    ${darkReset()}
    body{
      display:flex;flex-direction:column;align-items:center;
      padding:24px;min-height:100vh;
    }
    .viewer{max-width:900px;width:100%;position:relative;z-index:10}
    .viewer-header{
      display:flex;align-items:center;gap:12px;
      margin-bottom:20px;flex-wrap:wrap;
    }
    .viewer-header .back{
      display:inline-flex;align-items:center;gap:4px;
      padding:8px 14px;border-radius:10px;
      font-size:13px;color:${THEME.muted};
      border:1px solid ${THEME.border};
      transition:all 0.15s ease;
    }
    .viewer-header .back:hover{color:${THEME.text};border-color:${THEME.borderHover};background:rgba(255,255,255,0.04)}
    h1{
      font-size:18px;font-weight:600;word-break:break-all;
      color:${THEME.text};flex:1;min-width:200px;
    }
    video,img,audio{
      max-width:100%;height:auto;border-radius:14px;
      box-shadow:0 10px 40px rgba(0,0,0,0.4);
    }
    #notice{margin-top:12px;color:#fca5a5;font-size:13px}
    .file-card{
      background:${THEME.card};
      backdrop-filter:blur(24px);
      border:1px solid ${THEME.border};
      border-radius:20px;padding:48px 32px;text-align:center;
      box-shadow:0 4px 32px rgba(0,0,0,0.3);
    }
    .file-card-icon{font-size:56px;margin-bottom:14px}
    .file-card-name{
      font-size:17px;font-weight:600;word-break:break-all;
      margin-bottom:6px;color:${THEME.text};
    }
    .file-card-size{font-size:14px;color:${THEME.muted};margin-bottom:20px}
    .btn-dl{
      display:inline-flex;align-items:center;gap:6px;
      background:${THEME.accentGradient};color:#fff;
      padding:11px 24px;border-radius:12px;
      text-decoration:none;font-size:14px;font-weight:600;
      transition:all 0.2s ease;
    }
    .btn-dl:hover{
      transform:translateY(-1px);
      box-shadow:0 8px 30px rgba(236,72,153,0.3);
    }
    @media(max-width:600px){
      body{padding:16px}
      h1{font-size:16px}
      .file-card{padding:32px 20px}
    }
  </style>
</head>
<body>
  <div class="ambient-bg">
    <div class="ambient-orb"></div>
  </div>
  <div class="viewer">
    <div class="viewer-header">
      <a href="javascript:history.back()" class="back">← 返回</a>
      <h1>${escapeHtml(name)}</h1>
    </div>
    ${isPlaylist ? `<video id="player" controls></video><div id="notice"></div>` : isMedia ? (isImage ? `<img alt="${escapeHtml(name)}" src="${mediaUrl}" />` : `<video controls src="${mediaUrl}"></video>`) : isAudio ? `<audio controls src="${mediaUrl}"></audio>` : `<div class="file-card">
      <div class="file-card-icon">&#128196;</div>
      <div class="file-card-name">${escapeHtml(name)}</div>
      <div class="file-card-size">${escapeHtml(sizeText)}</div>
      <a class="btn-dl" href="${downloadUrl}">&#10515; 下载文件</a>
    </div>`}
    ${hlsScript}
  </div>
</body>
</html>`;
}

// ── Share page ─────────────────────────────────────────────────────────────
function sharePage({ name, size, uploadedAt, expiresAt, remaining, shareUrl, directDlUrl, viewUrl, downloadUrl }) {
  const safeName = escapeHtml(name);
  const safeShareUrl = escapeHtml(shareUrl || "");
  const safeDirectDlUrl = escapeHtml(directDlUrl || "");
  const safeViewUrl = escapeHtml(viewUrl || "");
  const safeDownloadUrl = escapeHtml(downloadUrl || "");
  const uploadedText = uploadedAt ? new Date(uploadedAt).toLocaleString("zh-CN") : "未知";
  const expiresText = expiresAt ? new Date(expiresAt).toLocaleString("zh-CN") : "未知";

  return `<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeName} · 文件分享</title>
  <meta name="description" content="${safeName} - ${formatBytes(size)}" />
  <style>
    ${darkReset()}
    body{
      display:flex;align-items:center;justify-content:center;
      min-height:100vh;padding:24px;
    }
    .ambient-bg{
      position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0;
    }
    .ambient-orb{
      position:absolute;top:-200px;left:-200px;
      width:800px;height:800px;border-radius:50%;
      background:radial-gradient(circle,rgba(236,72,153,0.15) 0%,rgba(236,72,153,0.04) 40%,transparent 70%);
      animation:orb-pulse 8s ease-in-out infinite;
    }
    @keyframes orb-pulse{
      0%,100%{transform:scale(1);opacity:0.7}
      50%{transform:scale(1.08);opacity:1}
    }
    .share-card{
      width:100%;max-width:560px;position:relative;z-index:10;
      background:rgba(28,25,23,0.7);
      backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);
      border:1px solid rgba(255,255,255,0.08);
      border-radius:20px;padding:36px 32px;
      box-shadow:0 4px 32px rgba(0,0,0,0.3),0 0 0 1px rgba(255,255,255,0.03) inset;
    }
    .share-header{
      display:flex;align-items:center;gap:14px;margin-bottom:24px;
    }
    .share-icon{
      width:52px;height:52px;border-radius:14px;
      background:rgba(236,72,153,0.1);
      border:1px solid rgba(236,72,153,0.2);
      display:flex;align-items:center;justify-content:center;
      font-size:26px;flex-shrink:0;
    }
    .share-title{flex:1;min-width:0}
    .share-title h1{
      font-size:18px;font-weight:700;word-break:break-all;
      color:${THEME.text};margin-bottom:4px;
    }
    .share-title .size-tag{
      font-size:12px;color:${THEME.accent};
      background:rgba(236,72,153,0.1);
      padding:2px 10px;border-radius:20px;font-weight:500;
    }
    .meta-grid{
      display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:24px;
    }
    .meta-item{
      background:rgba(255,255,255,0.02);
      border:1px solid rgba(255,255,255,0.06);
      border-radius:12px;padding:14px 16px;
    }
    .meta-item .label{
      font-size:10px;color:${THEME.subtle};
      text-transform:uppercase;letter-spacing:0.06em;
      font-weight:600;margin-bottom:4px;
    }
    .meta-item .value{font-size:14px;font-weight:500;color:${THEME.text}}
    .actions{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:24px}
    .btn-primary{
      display:inline-flex;align-items:center;gap:6px;
      background:${THEME.accentGradient};color:#fff;
      padding:11px 20px;border-radius:11px;
      text-decoration:none;font-size:14px;font-weight:600;
      transition:all 0.18s ease;
    }
    .btn-primary:hover{
      transform:translateY(-1px);
      box-shadow:0 8px 30px rgba(236,72,153,0.3);
    }
    .btn-outline{
      display:inline-flex;align-items:center;gap:6px;
      padding:11px 20px;border-radius:11px;
      border:1px solid rgba(255,255,255,0.1);color:${THEME.muted};
      text-decoration:none;font-size:14px;font-weight:600;
      transition:all 0.18s ease;
    }
    .btn-outline:hover{background:rgba(255,255,255,0.04);color:${THEME.text}}
    .link-section{margin-top:14px}
    .link-section .label{
      font-size:11px;color:${THEME.subtle};
      text-transform:uppercase;letter-spacing:0.06em;
      font-weight:600;margin-bottom:8px;
    }
    .link-row{
      display:flex;align-items:center;gap:8px;
      background:rgba(255,255,255,0.02);
      border:1px solid rgba(255,255,255,0.06);
      border-radius:10px;padding:10px 14px;
    }
    .link-row input{
      flex:1;background:transparent;border:none;
      color:${THEME.muted};font-size:12px;outline:none;
      font-family:"SF Mono","Fira Code",monospace;
    }
    .link-row button{
      padding:7px 14px;border-radius:8px;
      border:1px solid rgba(255,255,255,0.1);
      background:rgba(255,255,255,0.04);color:${THEME.muted};
      font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;
      transition:all 0.15s ease;
    }
    .link-row button:hover{background:rgba(255,255,255,0.08);color:${THEME.text}}
    @media(max-width:500px){
      .share-card{padding:24px 18px;border-radius:16px}
      .meta-grid{grid-template-columns:1fr}
      .actions{flex-direction:column}
      .actions .btn-primary,.actions .btn-outline{justify-content:center}
    }
  </style>
</head>
<body>
  <div class="ambient-bg">
    <div class="ambient-orb"></div>
  </div>
  <div class="share-card">
    <div class="share-header">
      <div class="share-icon">&#128206;</div>
      <div class="share-title">
        <h1>${safeName}</h1>
        <span class="size-tag">${formatBytes(size)}</span>
      </div>
    </div>
    <div class="meta-grid">
      <div class="meta-item"><div class="label">上传时间</div><div class="value">${escapeHtml(uploadedText)}</div></div>
      <div class="meta-item"><div class="label">到期时间</div><div class="value">${escapeHtml(expiresText)}</div></div>
      <div class="meta-item" style="grid-column:1/-1"><div class="label">剩余时间</div><div class="value">${escapeHtml(remaining)}</div></div>
    </div>
    <div class="actions">
      ${safeViewUrl ? `<a class="btn-primary" href="${safeViewUrl}" target="_blank">&#128065; 预览</a>` : ""}
      ${safeDownloadUrl ? `<a class="btn-outline" href="${safeDownloadUrl}" target="_blank">&#10515; 下载</a>` : ""}
    </div>
    ${safeShareUrl ? `<div class="link-section"><div class="label">短链接</div><div class="link-row"><input id="shortUrl" value="${safeShareUrl}" readonly /><button data-copy="shortUrl">复制</button></div></div>` : ""}
    ${safeDirectDlUrl ? `<div class="link-section"><div class="label">直下链接 · 免Token · 100次/时</div><div class="link-row"><input id="directDlUrl" value="${safeDirectDlUrl}" readonly /><button data-copy="directDlUrl">复制</button></div></div>` : ""}
    <div class="link-section"><div class="label">预览链接</div><div class="link-row"><input id="viewUrl" value="${safeViewUrl}" readonly /><button data-copy="viewUrl">复制</button></div></div>
    <div class="link-section"><div class="label">下载链接</div><div class="link-row"><input id="downloadUrl" value="${safeDownloadUrl}" readonly /><button data-copy="downloadUrl">复制</button></div></div>
  </div>
  <script>
    function copyInput(id) {
      var input = document.getElementById(id);
      if (!input) return;
      try { navigator.clipboard.writeText(input.value); } catch (e) { window.prompt('复制链接', input.value); }
    }
    document.querySelectorAll('button[data-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () { copyInput(btn.getAttribute('data-copy')); });
    });
  </script>
</body>
</html>`;
}

// ── Exports ────────────────────────────────────────────────────────────────
export {
  loginPage,
  publicHomePage,
  adminStyles,
  adminShell,
  adminPage,
  statsPage,
  r2Page,
  viewPage,
  sharePage,
};
