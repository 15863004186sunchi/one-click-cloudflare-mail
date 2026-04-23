# Cloudflare 临时邮箱一键部署文档

## 概览

这套项目基于以下组件：

- `Cloudflare Workers`
- `Cloudflare KV`
- `Cloudflare Email Routing`
- `Resend`
- 可选：`Cloudflare Access`

默认部署后的职责分工：

- `mail.<你的域名>`：Web UI 和 API 入口
- `<你的域名>`：临时邮箱收件域
- `Cloudflare Email Routing`：负责收信并投递给 Worker
- `Resend`：负责把命中中转规则的邮件重新发到目标邮箱
- `Cloudflare Access`：可选，保护 `mail.<你的域名>` 访问

## 前置准备

部署前需要满足这些条件：

1. 你已经有一个托管在 Cloudflare 的域名
2. 该域名的 nameserver 已切换到 Cloudflare
3. Cloudflare 里的 zone 状态已经是 `Active`
4. 你已经注册 Resend 账号
5. 本机已安装 Node.js 和 `wrangler`

建议版本：

- `Node.js`：20 或更高
- `wrangler`：4.x

安装 Wrangler：

```powershell
npm install -g wrangler
```

## 需要准备的参数

部署脚本会读取这些值：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_ZONE_ID`
- `RESEND_API_KEY`
- 可选：`ACCESS_ALLOW_EMAILS`

### 1. Cloudflare API Token

获取位置：

1. 打开 Cloudflare 控制台
2. 进入 `管理账户 -> 账户 API 令牌`
3. 创建 `自定义 Token`

基础部署至少需要这些权限：

账户级：

- `Workers Scripts` -> `Edit`
- `Workers KV Storage` -> `Edit`

区域级：

- `Zone` -> `Read`
- `DNS` -> `Edit`
- `Workers Routes` -> `Edit`
- `Email Routing` -> `Edit`

如果你还要自动化开启 Cloudflare Access，再额外加这些账户级权限：

- `Access: Apps` -> `Read`、`Edit`
- `Access: Policies` -> `Read`、`Edit`
- `Access: Identity Providers` -> `Read`、`Edit`
- `Access: Organizations, Identity Providers, and Groups` -> `Read`、`Edit`

建议：

- 不要使用 Global API Key
- 资源范围尽量限制到你的账户和目标 zone

### 2. Cloudflare Account ID

获取位置：

1. 打开 Cloudflare 控制台
2. 进入任意站点概览页
3. 在右侧 `API` 区域可以看到 `Account ID`

### 3. Cloudflare Zone ID

获取位置：

1. 打开目标域名的 Cloudflare 概览页
2. 在右侧 `API` 区域复制 `Zone ID`

### 4. Resend API Key

获取位置：

1. 打开 Resend 控制台
2. 进入 `API Keys`
3. 创建新的 Key

建议配置：

- `Permission`：`Full access`
- `Domain`：`All Domains`

### 5. ACCESS_ALLOW_EMAILS（可选）

只有在启用 Cloudflare Access 时才需要。

格式示例：

```text
you@example.com,backup@example.com
```

脚本会把这些邮箱写入 Access allow policy，只有这些邮箱能通过 One-Time PIN 登录。

## Resend 域名策略

脚本当前默认复用主域发信：

- 收件域：`<你的域名>`
- 发信域：`<你的域名>`

这样做的原因是：

- Resend 免费计划通常只有 1 个域名额度
- 直接复用主域最容易跑通

如果你的 Resend 套餐允许多个域名，也可以改成单独发信子域：

```powershell
.\deploy.ps1 -Domain "example.com" -SendSubdomain "send"
```

此时发信域会变成：

- `send.example.com`

## 一键部署会自动完成什么

运行 `deploy.ps1` 后，脚本会自动执行：

1. 检查或创建 `mail.<domain>` 的代理 DNS 记录
2. 检查或复用 KV namespace
3. 重写 `wrangler.toml`
4. 把 `RESEND_API_KEY` 写入 Worker Secret
5. 部署 Worker
6. 启用 Cloudflare Email Routing
7. 把 catch-all 绑定到 Worker
8. 检查或创建 Resend 域名
9. 把 Resend 所需 DNS 同步到 Cloudflare
10. 触发 Resend 域名验证
11. 可选：初始化 Cloudflare Zero Trust 组织
12. 可选：创建 One-Time PIN IdP、Access App、Allow Policy

## 如何运行

### 基础部署

```powershell
$env:CLOUDFLARE_API_TOKEN = "你的 Cloudflare API Token"
$env:CLOUDFLARE_ACCOUNT_ID = "你的 Cloudflare Account ID"
$env:CLOUDFLARE_ZONE_ID = "你的 Cloudflare Zone ID"
$env:RESEND_API_KEY = "你的 Resend API Key"

.\deploy.ps1 -Domain "example.com"
```

### 启用 Cloudflare Access

```powershell
$env:CLOUDFLARE_API_TOKEN = "你的 Cloudflare API Token"
$env:CLOUDFLARE_ACCOUNT_ID = "你的 Cloudflare Account ID"
$env:CLOUDFLARE_ZONE_ID = "你的 Cloudflare Zone ID"
$env:RESEND_API_KEY = "你的 Resend API Key"
$env:ACCESS_ALLOW_EMAILS = "you@example.com,backup@example.com"

.\deploy.ps1 -Domain "example.com" -EnableAccess
```

### 使用独立发信子域

```powershell
$env:CLOUDFLARE_API_TOKEN = "你的 Cloudflare API Token"
$env:CLOUDFLARE_ACCOUNT_ID = "你的 Cloudflare Account ID"
$env:CLOUDFLARE_ZONE_ID = "你的 Cloudflare Zone ID"
$env:RESEND_API_KEY = "你的 Resend API Key"

.\deploy.ps1 -Domain "example.com" -SendSubdomain "send"
```

## 部署后如何验证

### 基础链路验证

1. 打开 `https://mail.<你的域名>`
2. 如果启用了 Access，会先跳到登录页
3. 登录后点击“随机”生成邮箱
4. 发一封测试邮件到该地址
5. 确认页面收件箱能看到邮件

### 中转验证

1. 在“批次管理”里创建一组转发地址
2. 任选一个地址发送测试邮件
3. 确认目标邮箱收到了转发邮件
4. 确认 Resend 控制台里有发送记录

### Access 验证

1. 用无痕窗口打开 `https://mail.<你的域名>`
2. 应该跳到 `cloudflareaccess.com` 登录页
3. 只有 `ACCESS_ALLOW_EMAILS` 中的邮箱可以登录
4. 登录后页面右上角会显示当前登录邮箱，并提供退出按钮

## 当前默认行为

### 发信与中转

- 默认转发邮件使用纯文本正文
- 这样体积更小、稳定性更高
- HTML 样式、内联图片、附件不会自动保留

### Access 会话

- 默认 `session_duration`：`720h`
- 也就是 30 天
- 登出地址：

```text
/cdn-cgi/access/logout
```

## 注意事项

1. 如果域名在 Cloudflare 里还不是 `Active`，先不要部署
2. 如果 Resend 域名一直 `pending`，通常是 DNS 传播还没完成
3. 如果 Resend 免费计划只有 1 个域名额度，优先使用主域发信
4. 脚本会重写 `wrangler.toml`，不要手工把密钥写回去
5. 如果你曾把 token 或 key 发到聊天、截图、日志里，建议部署完成后轮换
6. Cloudflare Access 保护的是 `mail.<domain>` 的 HTTP 入口，不影响收信链路

## 常见问题

### 1. Cloudflare API 报 `Authentication error`

通常原因：

- Token 复制错了
- Token 没包含目标 zone
- 权限少了

先确认：

- `Zone Resources` 包含目标域名
- `Account Resources` 包含目标账户

### 2. Resend 报域名数量超限

原因通常是：

- 免费计划只允许 1 个域名

解决方式：

- 继续使用主域发信
- 或升级 Resend 套餐

### 3. Access API 报 `not_enabled`

脚本现在会自动初始化 Zero Trust organization。  
如果仍失败，通常是账户级 Access 权限不完整，优先检查：

- `Access: Apps`
- `Access: Policies`
- `Access: Identity Providers`
- `Access: Organizations, Identity Providers, and Groups`

### 4. 登录后没有权限

检查：

- `ACCESS_ALLOW_EMAILS` 是否包含该邮箱
- 邮箱之间是否用英文逗号分隔

### 5. 页面打不开但邮件还能收

通常说明：

- `mail.<domain>` 路由或 Access 有问题

而不是邮件链路本身故障，因为收信走的是：

- `Cloudflare Email Routing -> Worker email()`

## 推荐的日常用法

如果你只是自己使用，推荐：

1. 启用 Cloudflare Access
2. 只给自己的邮箱加入 `ACCESS_ALLOW_EMAILS`
3. 保持默认主域发信
4. 继续使用当前纯文本中转策略

这样是当前这套实现里最稳、最省事的组合。
