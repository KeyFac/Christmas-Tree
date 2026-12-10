# 部署说明

项目只有一个 Python 进程加一组静态文件：后端用标准库（`http.server` + `sqlite3`），
前端是原生 HTML / CSS / JS，无第三方依赖、无构建步骤，部署就是「放上去、起进程」。

```
Python 3.14  →  C:\apps\ChristmasTree\server.py --host 127.0.0.1 --port 8000
  ▼
SQLite: C:\apps\ChristmasTree\data\app.db
```

## Windows 服务器

| 项目 | 值 |
| --- | --- |
| 程序目录 | `C:\apps\ChristmasTree` |
| 启动脚本 | `C:\apps\ChristmasTree\run.cmd` |
| 计划任务 | `ChristmasTree`（SYSTEM 身份，开机自启，失败 1 分钟后重试，最多 5 次） |
| 监听 | `127.0.0.1:8000` |
| 日志 | `C:\apps\ChristmasTree\logs\server.log` |
| 数据 | `data\app.db`（SQLite）、`data\secret`（会话与找回码的签名密钥） |

`run.cmd` 里设置两个环境变量：

```bat
set TRUST_PROXY=1
set BASE_URL=https://你的域名
```

- `BASE_URL`：固定对外地址，分享链接、找回二维码都用它。
- `TRUST_PROXY=1`：当程序前面有同机的反向代理时，按它传来的 `X-Forwarded-For`
  取访客真实 IP；没有反向代理就不要设置。否则所有访客都会被当成 127.0.0.1，
  限流会串在一起，本机调试接口也会被外人当成本机。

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

## 已验证的事项

- 匿名领取 → 写祝福 → 树主能看到 → 换个没有 cookie 的访客只看到 `total=1`、内容 0 条
- 换 cookie 后用找回码恢复身份成功；错误找回码返回 404
- 限流生效（连续领取，第 7 次起 429）
- 外部 IP 调 `/api/dev/login {"as": ...}` 无法切换身份
- 测试数据已清空（0 用户 0 祝福）
