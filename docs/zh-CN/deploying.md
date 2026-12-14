# 部署指南

EdgeMail 完全运行在你的 Cloudflare 帐号上。推荐使用 Wrangler CLI 部署，便于控制版本、密钥和队列。

## 1. 环境要求

- Node.js 24 及以上
- pnpm 12 及以上
- Cloudflare 帐号
- 一个 DNS 托管在 Cloudflare 的域名
- 已登录 Wrangler：`wrangler login`

```bash
pnpm install
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build
```

## 2. 配置 Wrangler

编辑 `wrangler.jsonc`：

- `name`：Worker 名称
- `routes`：邮箱入口域名，例如 `mail.example.com`
- `BUCKET`：R2 Bucket 名称
- `REGISTRY` / `MAILBOX`：Durable Object 绑定
- `EMAIL`：Cloudflare Email Service 绑定
- `queues.consumers`：投递事件队列

创建 R2 Bucket：

```bash
wrangler r2 bucket create edgemail
```

创建投递事件队列和死信队列：

```bash
wrangler queues create edgemail-email-events
wrangler queues create edgemail-email-events-dlq
```

也可以运行：

```bash
pnpm run setup:queues
```

## 3. 设置 Secrets

至少配置以下密钥：

```bash
wrangler secret put ACCESS_TEAM_DOMAIN
wrangler secret put ACCESS_AUD
wrangler secret put ADMIN_EMAILS
wrangler secret put ENCRYPTION_KEY
```

可选：

```bash
wrangler secret put TRACKING_SECRET
wrangler secret put EVENTS_SETUP_TOKEN
wrangler secret put CLOUDFLARE_ACCOUNT_ID
```

说明：

- `ACCESS_TEAM_DOMAIN`：Cloudflare Access 团队域名，例如 `https://your-team.cloudflareaccess.com`
- `ACCESS_AUD`：Access Application Audience
- `ADMIN_EMAILS`：逗号分隔的管理员邮箱
- `ENCRYPTION_KEY`：AI 密钥和 Webhook 密钥的加密密钥，必须妥善备份
- `TRACKING_SECRET`：Open Tracking 扩展签名密钥
- `EVENTS_SETUP_TOKEN`：具有 Queues Write 和 Zone Read 权限的 Cloudflare API Token
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 帐号 ID

## 4. 配置登录与 Cloudflare Access

1. 在 Zero Trust → Access → Applications 创建 Self-hosted 应用。
2. 入口域名填写邮箱访问域名，例如 `mail.example.com`。
3. 添加允许访问的管理员用户或邮箱策略。
4. 将 Application Audience 写入 `ACCESS_AUD`。
5. 将团队域名写入 `ACCESS_TEAM_DOMAIN`。
6. 将保护路径限制为 `/access` 和 `/access/*`。Access 登录回调会把已验证身份转换成本地会话。

邮箱帐号 + 密码登录不依赖 Access；注册必须使用管理员在 `/admin/users` 生成的邀请码。Access 保留为管理员兜底登录方式。公开主页、`/login`、`/register`、`/mail`、`/api`、`/admin` 等路径由 Worker 的本地会话校验保护。

由于 Access 只保护 `/access/*`，Open Tracking 的 `/t/*` 和 `/c/*` 天然公开；如果改为保护整个域名，才需要为它们添加 Access Bypass 策略。

## 5. 配置邮件域名

### Email Routing（收信）

1. 在 Cloudflare 域名中启用 Email Routing。
2. 添加目标地址并完成验证。
3. 将域名的 Catch-all 规则指向 `edgemail` Worker。
4. 确认 MX 记录已由 Cloudflare 自动配置。

### Email Service（发信）

1. 为每个发信域名启用 Email Service。
2. 完成服务商 onboarding。
3. Workers Free 只能发往已验证目标地址；向任意收件人发信需要 Workers Paid。

### 添加邮箱

部署后先通过 Access 兜底登录，在 `/admin/users` 创建本地管理员帐号或生成邀请码，然后访问 `/admin/mailboxes`：

1. 添加域名。
2. 添加邮箱。
3. 添加成员并设置所有者、成员或只读查看者角色。
4. 为邮箱添加别名（可选）。

## 6. 部署

```bash
pnpm run deploy
```

该命令会先创建队列，再执行构建和 `wrangler deploy`。

部署后打开 `/admin`，使用“设置”检查清单确认：

- Access 是否正常
- 管理员是否配置
- R2 是否可访问
- 投递事件队列是否存在
- 域名和邮箱是否已添加
- 是否已经成功收信
- 是否已经成功发信

## 7. 数据库迁移

- Mailbox Durable Object 当前迁移版本为 v33。
- Registry Durable Object 当前迁移版本为 v18（本地帐号、会话与邀请码）。
- 数据库变更为前向兼容，并在首次访问时自动应用。
- 不支持降级。需要回滚时请从备份恢复。

## 8. 备份

在 `/admin` 中展开邮箱，进入备份区域：

- 配置定时快照。
- 手动创建快照。
- 下载 ZIP 备份。
- 从快照合并恢复。

备份恢复不会回滚现有邮件的已读、星标和标签状态。

建议同时备份：

- R2 中的数据
- `ENCRYPTION_KEY`
- Wrangler 配置
- Access 应用和策略配置

## 8.1 使用 Resend 收发邮件

1. 在 Resend 创建 **Full access API Key**。
2. 打开 EdgeMail 右上角九点菜单 → Resend，粘贴 API Key 并启用。
3. 在 Resend 验证发信域名，按提示添加 SPF / DKIM 记录。
4. 收信时，将域名的 MX 记录指向 Resend。若根域名已用于其他收信服务，建议使用子域名。
5. Full access Key 会自动创建 `email.received` Webhook；发送专用 Key 仍可发信，但收信需要 Full access Key。

Resend API Key 加密保存，不会返回浏览器。Webhook 地址为：

```text
https://你的邮箱域名/internal/resend/inbound
```

## 9. 计划与费用

| 能力 | Workers Free | Workers Paid |
|---|---|---|
| 运行 Worker、Durable Object、R2 | 可以，受免费额度限制 | 可以 |
| 向任意收件人发信 | 不可以，仅限已验证目标 | 可以 |
| Email Service | 按 Cloudflare 规则 | 按 Cloudflare 规则 |
| R2 存储与操作 | 受免费额度限制 | 按用量计费 |
| 投递事件队列 | 受免费额度限制 | 按用量计费 |

EdgeMail 设置页会显示邮件存储与 50 GB 软 R2 配额的使用比例，达到软上限不会直接拒收邮件，但应尽快清理或归档。

## 10. 浏览器支持

支持当前及上一个主要版本的 Chrome、Edge、Firefox、Safari。

- Chrome / Edge：可安装为应用。
- iPhone / iPad：使用“分享 → 添加到主屏幕”。
- iOS 通知：需要 iOS 16.4 及以上，并从已安装应用打开。

## 11. 常见问题

### 登录后反复跳回 Access

检查 `ACCESS_TEAM_DOMAIN` 和 `ACCESS_AUD` 是否与 Access 应用完全一致。

### 收不到邮件

检查域名 MX、Email Routing Catch-all 和目标地址验证状态。

### 发信失败

检查 Email Service 是否已为该域名开通；Workers Free 只能发往已验证地址。

### 投递事件未出现

确认两个队列已创建，并配置 `EVENTS_SETUP_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`，然后在 `/admin` 中订阅发信域名。

### 设置页无法滚动

确认使用最新版本；EdgeMail 已修复设置页底部空白和页面级滚动锁定问题。
