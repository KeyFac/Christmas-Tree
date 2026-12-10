# 部署说明

线上地址：<https://xmastree.example.com>

```
浏览器
  │ HTTPS 443
  ▼
Azure Linux（<proxy-host>，<proxy-public-ip>）
  │ Nginx 终止 TLS  →  127.0.0.1:8100
  │ SSH 隧道（systemd 守护，加密、不开公网端口）
  ▼
Windows Server 2022（<windows-host>:<ssh-port>）
  │ Python 3.14  →  C:\apps\ChristmasTree\server.py --host 127.0.0.1 --port 8000
  ▼
SQLite: C:\apps\ChristmasTree\data\app.db
```

## Windows 服务器

| 项目 | 值 |
| --- | --- |
| 程序目录 | `C:\apps\ChristmasTree` |
| 启动脚本 | `C:\apps\ChristmasTree\run.cmd` |
| 计划任务 | `ChristmasTree`（SYSTEM 身份，开机自启，失败 1 分钟后重试，最多 5 次） |
| 监听 | `127.0.0.1:8000`（只对本机开放，外网只能经隧道进来） |
| 日志 | `C:\apps\ChristmasTree\logs\server.log` |
| 数据 | `data\app.db`（SQLite）、`data\secret`（会话与找回码的签名密钥） |

`run.cmd` 里设置了两个环境变量：

```bat
set TRUST_PROXY=1
set BASE_URL=https://xmastree.example.com
```

- `TRUST_PROXY=1` 让程序在「对端是本机」时读取 Nginx 传来的真实 IP；
  否则所有访客都会被当成 127.0.0.1，限流会串在一起，本机调试接口也会被外人当成本机。
- `BASE_URL` 固定对外地址，分享链接、找回二维码都用它。

常用操作：

```powershell
Stop-ScheduledTask  -TaskName ChristmasTree      # 停止
Start-ScheduledTask -TaskName ChristmasTree      # 启动
Get-ScheduledTask   -TaskName ChristmasTree      # 看状态
Get-Content C:\apps\ChristmasTree\logs\server.log -Tail 50 -Wait   # 跟日志
```

更新代码：把新的 `server.py` 和 `static/` 覆盖到 `C:\apps\ChristmasTree`，
然后 `Stop-ScheduledTask` → `Start-ScheduledTask`。`data\` 不要覆盖，
否则树和祝福全丢（`data\secret` 换了还会让所有找回码失效）。

## Azure 反向代理

`/etc/systemd/system/xmastree-tunnel.service` —— 到 Windows 的 SSH 隧道：

- `127.0.0.1:8100` → Windows 上的 `127.0.0.1:8000`
- `Restart=always`、`RestartSec=5`，开机随 `multi-user.target` 启动
- 密钥：`/root/.ssh/xmas_key`（600，root）

`/etc/nginx/sites-available/xmastree.conf`（已软链到 `sites-enabled`）：

- 80 端口：ACME 验证目录 + 其余 301 到 HTTPS
- 443 端口：Let's Encrypt 通配证书 `/etc/letsencrypt/live/example.com/`
- 反代到 `http://127.0.0.1:8100`，`proxy_set_header X-Forwarded-For $remote_addr;`
  —— 这里必须是 `$remote_addr`（覆盖），不能用 `$proxy_add_x_forwarded_for`（追加），
  否则访客可以自己伪造 `X-Forwarded-For: 127.0.0.1` 冒充本机
- 站点级开了 gzip（`jsqr.js` 从 257 KB 压到 58 KB），只对这个域名生效
- 日志：`/var/log/nginx/xmastree.access.log`、`xmastree.error.log`

常用操作：

```bash
sudo systemctl status xmastree-tunnel
sudo systemctl restart xmastree-tunnel
sudo nginx -t && sudo systemctl reload nginx
tail -f /var/log/nginx/xmastree.access.log
```

## DNS

Cloudflare 里为 `example.com` 添加：

| 类型 | 名称 | 内容 | 代理状态 |
| --- | --- | --- | --- |
| A | `xmastree` | `<proxy-public-ip>` | 仅 DNS（灰云） |

和现有的 `file.example.com` 保持一致（那条也是直连 Azure 公网 IP）。

## 证书

`*.example.com` 通配证书有效期到 **2027-02-24**，走 DNS-01 验证（Cloudflare）。

现状（2026-12-09 核对）：

- `/root/.cloudflare.ini` 已换成新 Token，`/user/tokens/verify` 返回 `active`
- `certbot renew --cert-name example.com --dry-run` 通过，说明 Token 有写 TXT 记录的权限
- `certbot.timer` 已启用并在运行，下次触发见 `systemctl list-timers certbot.timer`
- `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` 会在续期后自动 reload Nginx

Token 以后若再过期或权限变更，续期会失败并留下日志：
`sudo certbot renew --cert-name example.com --dry-run` 是快速自检。


## 已验证的事项

- DNS：`xmastree.example.com` → `<proxy-public-ip>`，证书校验通过（`ssl_verify_result=0`）
- 公网访问：首页、`/styles.css`、`/app.js`、`/qrcode.js`、`/favicon.svg` 全部 200；HTTP 301 到 HTTPS
- 匿名领取 → 写祝福 → 树主能看到 → 换个没有 cookie 的访客只看到 `total=1`、内容 0 条
- 换 cookie 后用找回码恢复身份成功；错误找回码返回 404
- 限流按真实 IP 计算（连领 8 次，第 7 次起 429），说明 `X-Forwarded-For` 透传正确
- 外部 IP 调 `/api/dev/login {"as": ...}` 无法切换身份
- 隧道重启后自动恢复；`systemctl is-enabled` 为 `enabled`
- 测试数据已清空（0 用户 0 祝福）

