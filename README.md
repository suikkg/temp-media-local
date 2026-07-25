# temp-media-local

自托管临时文件分享服务 — **本地存储版**。原 [Cloudflare Workers + R2](https://github.com/kk/) 的独立部署版本，用本地磁盘 + SQLite 替代云服务。

## 功能

- 📤 **分片上传** — 支持超大文件 (> 100MB)，自动合并
- 🔗 **短链接分享** — 6 位短码，方便分享
- ⏰ **自动过期** — 1 小时 ~ 7 天可配置
- 🔐 **密码保护** — 文件级 & 集合级密码
- 📦 **文件集合** — 多文件打包分享，支持密码和下载次数限制
- 🎨 **暗色 UI** — 现代化的暗色主题管理面板
- 📊 **配额管理** — 总容量、单文件大小、每日上传限制

## 架构对比

| | Cloudflare 版 | 本地版 |
|---|---|---|
| 存储 | R2 (5GB 免费) | 本地磁盘 (你说了算) |
| 元数据 | KV | SQLite |
| 配额 | Durable Objects | 内存 + SQLite |
| 运行时 | Worker | Express (Node.js) |
| 部署 | `wrangler deploy` | `npm start` + cloudflared |
| 流量费 | 免费 (10万请求/天) | 免费 (不限) |

## 环境要求

- **Node.js** >= 18
- **磁盘空间** — 建议 >= 5GB（你用 1.8TB 的 Arch Linux，够够的）
- **npm** 或 **pnpm**

## 快速开始

### 1. 本地安装

```bash
git clone https://github.com/YOUR_USER/temp-media-local.git
cd temp-media-local
cp .env.example .env
# 编辑 .env 修改密码和配置
npm install
npm start
```

访问 http://localhost:8787/admin 管理面板。

### 2. 通过 Cloudflare Tunnel 暴露公网

```bash
# 安装 cloudflared
sudo pacman -S cloudflared   # Arch Linux
# 或: curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o /usr/local/bin/cloudflared && chmod +x /usr/local/bin/cloudflared

# 启动隧道
cloudflared tunnel --url http://localhost:8787
```

首次运行会打开浏览器让你绑定域名。绑定后可以加 `--name` 参数直接使用已配置的隧道。

### 3. 设为系统服务 (systemd)

```bash
sudo tee /etc/systemd/system/temp-media.service << 'EOF'
[Unit]
Description=Temp Media Local Server
After=network.target

[Service]
Type=simple
User=YOUR_USER
WorkingDirectory=/path/to/temp-media-local
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl enable --now temp-media
```

```bash
sudo tee /etc/systemd/system/cloudflared-temp-media.service << 'EOF'
[Unit]
Description=Cloudflare Tunnel for temp-media
After=network.target temp-media.service
Requires=temp-media.service

[Service]
Type=simple
User=YOUR_USER
ExecStart=/usr/local/bin/cloudflared tunnel --url http://localhost:8787 --name YOUR_TUNNEL_NAME
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl enable --now cloudflared-temp-media
```

### 4. 定时清理过期文件

```bash
# crontab: 每小时清理一次
0 * * * * cd /path/to/temp-media-local && /usr/bin/node -e "require('./lib/db').cleanupExpired()" && curl -s -X POST http://localhost:8787/api/internal/cleanup > /dev/null
```

## 配置说明 (.env)

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | 8787 | 服务端口 |
| `ADMIN_USERNAME` | admin | 管理员用户名 |
| `ADMIN_PASSWORD` | — | 管理员密码 (**必须修改**) |
| `MEDIA_TTL_SECONDS` | 86400 | 文件默认存活时间 (24h) |
| `MAX_FILE_BYTES` | 3006477107 | 单文件上限 (2.8 GB) |
| `MAX_TOTAL_BYTES` | 5368709120 | 总存储上限 (5 GB) |
| `TOKEN_BYTES_PER_DAY` | 10737418240 | 每 token 每日上传上限 |
| `IP_BYTES_PER_DAY` | 53687091200 | 每 IP 每日上传上限 |
| `TOKEN_SIGNING_SECRET` | 自动生成 | URL token 签名密钥 |
| `STORE_DIR` | ./data/files | 文件存储目录 |
| `PART_SIZE_BYTES` | 8388608 | 分片大小 (8 MB) |

> 💡 你的 Arch Linux 有 1.8TB，建议把 `MAX_TOTAL_BYTES` 设为 `1800000000000` 左右。

## API 概览

### 上传
```
POST /api/upload/init        # 初始化上传 (返回 uploadToken)
POST /api/upload/part        # 上传分片 (multipart, file 字段)
POST /api/upload/complete    # 完成上传 (合并分片)
POST /api/upload/abort       # 取消上传
POST /api/sharex/upload      # 单文件直传 (< 25MB)
```

### 访问
```
GET  /media/:key?token=...   # 流式访问文件
GET  /view/:key?token=...    # 预览页
GET  /s/:shortCode           # 短链 (302 → 预览页)
GET  /d/:shortCode           # 直接下载
GET  /share/:shortCode       # 分享页 (含密码)
```

### 管理 (需登录)
```
GET  /api/files              # 文件列表
POST /api/files/delete        # 删除文件
POST /api/files/extend        # 延期 (1/3/5 天)
POST /api/files/shorten       # 生成短链接
GET  /api/status              # 服务器状态
GET  /api/quota               # 配额使用情况
```

## 注意事项

- **不要暴露在没有 Tunnel 的公网上** — 管理面板没有 CSRF 保护
- Token 签名密钥在生产环境请固定设置，不要每次启动重新生成
- SQLite 数据库在 `data/app.db`，可以备份这个文件来备份元数据
- 通过 Tunnel 访问时，Cloudflare 会自动处理 HTTPS

## License

MIT
