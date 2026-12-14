# 架构说明

## 总体结构

EdgeMail 由以下部分组成：

- React 前端
- Cloudflare Worker
- Registry Durable Object
- Mailbox Durable Object
- R2 Bucket
- Cloudflare Email Routing
- Cloudflare Email Service
- 可选投递事件队列
- 可选 Webhook 和 SSE

## Registry Durable Object

Registry 保存部署级数据：

- 域名
- 邮箱
- 成员与角色
- API Token
- Registry 管理员
- 审计记录

Registry 当前迁移版本为 v17。

## Mailbox Durable Object

每个邮箱拥有独立的 SQLite Durable Object，保存：

- 邮件与会话
- 标签
- 过滤器
- 联系人
- 设置
- 扩展数据
- 快照元数据

Mailbox 当前迁移版本为 v33。

## R2 存储

R2 保存：

- 原始邮件
- 大正文
- 附件
- 导入文件
- 备份快照

设置页显示 R2 软配额使用量。

## 收信流程

1. Cloudflare Email Routing 收到邮件。
2. Catch-all 规则将邮件发送到 Worker。
3. Worker 解析 MIME。
4. 邮件写入对应 Mailbox Durable Object。
5. 原始内容写入 R2。
6. 更新会话、标签和搜索索引。
7. 通过 WebSocket / SSE 通知前端。

## 发信流程

1. 前端或 API 创建草稿。
2. Worker 校验权限和审批策略。
3. 邮件进入 outbox。
4. Cloudflare Email Service 发送。
5. 发送结果写回会话。
6. 可选投递事件队列更新已投递、退信、拒绝等状态。

Workers Free 只能发往已验证目标地址。

## 权限模型

- Registry 管理员：管理所有域名、邮箱和成员。
- 邮箱所有者：管理该邮箱成员和设置。
- 邮箱成员：发送、更改和组织邮件。
- 只读查看者：仅阅读和搜索。

Worker 优先验证 30 天 HttpOnly `cfw_session` 本地会话，并执行邮箱级权限校验。密码使用 PBKDF2-SHA256（120,000 次迭代、随机盐）保存；会话令牌只存 SHA-256 哈希。注册必须使用管理员邀请码，邀请码只存哈希，可限制邮箱、设置有效期、单次使用并撤销。Cloudflare Access 仅保护 `/access/*`，回调把已验证身份转换成本地会话，作为管理员兜底登录方式。

## 安全渲染

- HTML 邮件经过清理。
- 脚本、事件属性和危险协议被移除。
- 外部资源默认受到限制。
- CSP 和安全响应头由 Worker 统一添加。

## Open Tracking

Open Tracking 使用签名图片和链接：

- `/t/*`：跟踪图片
- `/c/*`：跟踪链接点击

这些路径需要在 Access 中配置 Bypass。结果为近似值，无法保证用户真实打开。

## 数据库迁移

迁移为前向兼容，并在首次访问时自动执行。部署代码和 `wrangler.jsonc` 时应保持版本一致。不支持降级，需要回滚时从备份恢复。

## 队列

`edgemail-email-events` 接收 Email Service 投递事件，失败消息进入 `edgemail-email-events-dlq`。

## 扩展隔离

扩展按用户启用。未启用时，扩展不向前端暴露功能，对应 API 也会拒绝请求。
