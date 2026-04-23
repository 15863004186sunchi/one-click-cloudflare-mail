# Cloudflare Tempmail

这是一个基于 `Cloudflare Worker` + `Cloudflare KV` + `Cloudflare Email Routing` + `Resend` 的临时邮箱系统。

它支持两类能力：

- 临时收件箱：随机生成地址，或手动输入前缀找回某个地址的历史邮件
- 指定中转：批量生成邮箱地址，并把命中的邮件二次转发到你的目标邮箱

当前实现的收发链路是：

1. 邮件先进入 `Cloudflare Email Routing`
2. Email Routing 把邮件投递给 Worker
3. Worker 将邮件写入 `KV`
4. 如果该收件地址在 `route:{address}` 中配置了目标邮箱，Worker 再调用 `Resend` 转发

## 域名规划

默认采用下面这套方式：

- 页面访问域名：`mail.<你的域名>`
- 临时邮箱收件域名：`<你的域名>`
- Resend 发信域名：`<你的域名>`

这样做的原因是 Resend 免费套餐通常只有 1 个域名额度，直接复用主域最容易跑通。

如果你后面升级到支持多域名的套餐，或者想把收件域和发信域拆开，可以在部署时传：

```powershell
.\deploy.ps1 -Domain "happycode.ccwu.cc" -SendSubdomain "send"
```

这样发信域就会变成 `send.<你的域名>`。

## 需要准备的参数

部署脚本会从 PowerShell 参数或环境变量读取下面 4 个值：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_ZONE_ID`
- `RESEND_API_KEY`

说明：

- `RESEND_API_KEY` 通常以 `re_` 开头
- `CLOUDFLARE_API_TOKEN` 建议使用自定义 Token，而不是 Global API Key

## Cloudflare Token 权限

建议给这个 Token 最小权限：

- `Account` -> `Workers Scripts: Edit`
- `Account` -> `Workers KV Storage: Edit`
- `Zone` -> `Zone: Read`
- `Zone` -> `DNS: Edit`
- `Zone` -> `Workers Routes: Edit`
- `Zone` -> `Email Routing: Edit`

资源范围建议限制为：

- `Account Resources` -> 你的 Cloudflare 账户
- `Zone Resources` -> `Specific zone` -> 你的域名

## 一键部署

先安装 `wrangler`：

```powershell
npm install -g wrangler
```

然后在项目目录执行：

```powershell
$env:CLOUDFLARE_API_TOKEN = "你的 Cloudflare API Token"
$env:CLOUDFLARE_ACCOUNT_ID = "你的 Cloudflare Account ID"
$env:CLOUDFLARE_ZONE_ID = "你的 Cloudflare Zone ID"
$env:RESEND_API_KEY = "你的 Resend API Key"

.\deploy.ps1 -Domain "happycode.ccwu.cc"
```

默认会自动完成这些事情：

1. 创建或复用 `tempmail-kv`
2. 生成新的 `wrangler.toml`
3. 为 `mail.<你的域名>` 创建代理 DNS 记录
4. 把 `RESEND_API_KEY` 写入 Worker Secret
5. 部署 Worker
6. 启用 `Cloudflare Email Routing`
7. 设置 Catch-all -> Worker
8. 复用或创建 Resend 发信域 `<你的域名>`
9. 把 Resend 要求的 DNS 记录同步到 Cloudflare
10. 触发 Resend 域名校验

## Worker 配置

脚本会自动生成如下变量：

```toml
[vars]
MAIL_DOMAIN = "happycode.ccwu.cc"
SEND_DOMAIN = "happycode.ccwu.cc"
MAIL_TTL = "3600"
```

注意：

- `RESEND_API_KEY` 不再写进 `wrangler.toml`
- 它会作为 Worker Secret 注入

## 本地验证

运行测试：

```powershell
npm test
```

当前测试会覆盖：

- 发信域默认复用主域
- 转发 payload 的拼装逻辑
- `README.md` 的 UTF-8 中文文案回归

## 使用说明

部署完成后，打开：

```text
https://mail.<你的域名>
```

你可以：

- 点击“随机”生成一个新的临时邮箱
- 手动输入历史前缀，找回之前用过的地址
- 在“批次管理”里批量生成地址并绑定一个转发目标邮箱

## 注意事项

- Resend 这里只负责发信，不负责收信
- 真正的收信入口是 `Cloudflare Email Routing`
- 如果 Resend 域名一直是 `pending`，通常是 DNS 传播还没完成
- 如果你把密钥发到聊天、截图或日志里，建议部署完成后立即轮换
