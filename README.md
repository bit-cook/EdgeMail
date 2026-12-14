# EdgeMail

[中文](#) | [English](README.en.md)

EdgeMail 是一个完全运行在你自己的 Cloudflare 帐号上的自托管网页邮局，提供 Gmail 风格的邮件体验。项目基于 [cfw-mailbox](https://github.com/Prastavna/cfw-mailbox) v1.0.0，保留上游架构与 Apache-2.0 许可证，并加入默认中文、Resend 收发插件和若干稳定性改进。

**[打开在线演示](https://bit-cook.github.io/EdgeMail/)**：使用虚构邮件的完整界面，完全在浏览器内运行，不会发送真实邮件，刷新后重置。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/bit-cook/EdgeMail)

## EdgeMail 增加了什么

- 默认中文界面，并可在“语言”扩展中切换中文 / English
- EdgeMail 品牌与中文公开主页
- Cloudflare Access 登录修复
- 设置页滚动空白修复
- 管理员登录后自动进入管理后台
- Resend 收发插件：发信使用 Resend API；Full access Key 可自动配置收件 Webhook，密钥按用户加密保存
- 新版管理后台、帐号、人员、运维、投递事件、保留策略等中文文案

## 核心能力

- **收信**：使用 [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/)
- **发信**：使用 [Cloudflare Email Service](https://developers.cloudflare.com/email-service/)，也可通过 Resend 插件发信
- **独立邮箱**：每个邮箱运行在独立的 SQLite [Durable Object](https://developers.cloudflare.com/durable-objects/) 中
- **对象存储**：原始邮件与附件保存在 [R2](https://developers.cloudflare.com/r2/)
- **多用户、多域名**：管理员可添加域名、邮箱并授予成员权限；用户可作为所有者、成员或只读查看者打开被授权的邮箱
- **别名与个人身份**：邮箱可通过别名收信；每个人可拥有自己的签名、别名 Reply-To 和默认发件人
- **默认收集邮箱**：域名可将未知地址的邮件转入指定邮箱
- **安全登录**：支持邮箱帐号 + 密码登录，注册必须使用管理员邀请码；Cloudflare Access 仅保护登录回调，作为管理员兜底登录方式
- **单入口、多邮件域**：一次部署只使用一个入口域名，管理员可按需添加多个邮件域名

> 请按照[中文部署文档](docs/zh-CN/deploying.md)部署。Deploy 按钮可以创建基础资源，但域名、Access 策略和邮件路由仍需操作者完成。

## 部署按钮会自动完成什么

Deploy 按钮会创建 Worker、R2、Durable Object 和投递事件队列，应用数据库迁移，并请求主要密钥。它无法替操作者完成域名、Access 策略和邮件路由配置。

| 项目 | 是否自动 |
|---|---|
| Worker 构建与部署 | 是 |
| R2 Bucket | 是 |
| Durable Object 与数据库迁移 | 是 |
| `edgemail-email-events` 及死信队列 | 是 |
| 每小时备份 Cron | 是 |
| Cloudflare Access 应用与策略 | 否。仅保护 `/access` 和 `/access/*`，并设置 `ACCESS_TEAM_DOMAIN`、`ACCESS_AUD` |
| 管理员列表 | 部署时设置 `ADMIN_EMAILS` |
| 加密与跟踪密钥 | 部署时请求 `ENCRYPTION_KEY`；`TRACKING_SECRET` 可选 |
| Email Routing 与 MX / Catch-all | 否。需为域名启用并指向 Worker |
| Email Service 开通 | 否。需为每个发信域名单独开通 |
| 首个域名与邮箱 | 否。在 `/admin/mailboxes` 中添加 |
| 本地帐号与邀请码 | 否。管理员在 `/admin/users` 创建 |
| 服务商投递事件 | 可选。设置 `EVENTS_SETUP_TOKEN` 和 `CLOUDFLARE_ACCOUNT_ID` 后在 `/admin` 开启 |
| Open Tracking Access 绕过 | 推荐配置下不需要；若保护整个域名，才为 `/t/*` 和 `/c/*` 添加绕过策略 |

部署后打开 `/admin`，“设置”检查清单会显示剩余步骤，以及真实邮件是否已经收 / 发。完整流程见[中文部署文档](docs/zh-CN/deploying.md)。

## 功能

- 会话式邮件：归档、删除、垃圾邮件、已读 / 未读、星标、嵌套标签，均支持撤销
- 分屏阅读：会话列表可在打开邮件侧边或下方，支持水平 / 垂直分屏和可拖动分隔线
- Gmail 风格写信：富文本、附件、自动保存草稿、签名、撤销发送、定时发送、发送并归档、附件缺失提醒
- **邮件合并**：向群组或粘贴的名单发送个性化模板，支持节奏控制、进度统计和一键停止
- **日历邀请**：在邮件中查看事件、时间和地点，加入内置日历，并以标准 iCalendar 回复接受 / 待定 / 拒绝
- **服务商投递事件**：通过可选队列接收 Cloudflare Email Service 事件，在已发送中显示已投递、退信、拒绝、垃圾邮件等状态
- Gmail 搜索语法、延后、假期回复、键盘快捷键和可编辑 / 暂停 / 排序的过滤器
- 垃圾邮件处理：认证失败或被屏蔽的发件人邮件进入垃圾邮件，并显示警告横幅
- 可选 **Screener**：首次联系人邮件需手动允许或屏蔽
- 地址簿与邮件群组、vCard 导入导出、联系人和群组建议
- 废纸篓和垃圾邮件 30 天自动清空；保留策略可定期归档或删除旧会话，执行前可预览；支持 mbox 导出
- **导入**：支持 mbox、单个 `.eml` 和 `.eml` ZIP，显示上传进度，支持暂停 / 继续和去重重跑；ZIP 上限 64 MB
- **团队协作**：将会话分配给成员、内部备注、`@提及`，并在“分配给我”中查看自己的工作
- **定时快照**：在“高级 → 备份”中配置每个邮箱的快照，支持应用内合并恢复和 ZIP 下载
- **活动日志**：记录设置、过滤器、导入、导出、下载和失败的管理操作，支持筛选及 CSV / JSON 导出
- 可安装 PWA：新邮件、延后和审批通知，离线阅读，手机滑动操作
- 浅色、深色或跟随系统主题
- `/admin` 管理域名、邮箱和成员；**People** 目录可授予 / 撤销 Registry 管理员
- 设置页显示存储使用量，并按 50 GB 软 R2 配额给出警告
- 高级页显示当前版本，并在有新版本时提示
- 七个可选扩展：AI Assistant、Open Tracking、Templates、Follow-ups、Unsubscribe、Calendar、Resend
- 可选 **MCP Endpoint**：让 Claude Code、Cursor 等 MCP 客户端读取、搜索、起草和发送邮件
- 精细化 API Token：按邮箱和操作授权，默认发送需审批
- 签名 Webhook 与实时事件流（SSE），支持重试、投递日志和一次性密钥
- 统计分析：最近 7 / 30 / 90 天的发送、投递、退信、打开、点击、收信、入站认证、文件夹分布和本地存储使用量

## 扩展

可选功能位于右上角九点菜单。每个用户单独开启；未开启时扩展不会向界面添加内容，其 API 也会拒绝请求。扩展设置按用户保存，关闭后数据仍会保留。

| 扩展 | 功能 |
|---|---|
| **AI Assistant** | 总结会话、起草回复、改写文字，或使用你自己的服务商询问邮件内容。[详情](docs/zh-CN/ai-assistant.md) |
| **Open Tracking** | 记录邮件应用何时获取图片，或有人何时点击你选择跟踪的链接。结果为近似值。[原理](docs/zh-CN/architecture.md#open-tracking) |
| **Templates** | 保存常用邮件，并自动填充 `{{name}}`、`{{first}}`、`{{email}}`、`{{company}}` |
| **Follow-ups** | 发送时选择 2、3 或 7 天提醒；无人回复的会话会重新出现在跟进列表中 |
| **Unsubscribe** | 使用发件人的 `List-Unsubscribe` 链接，支持真正的一键退订 |
| **Calendar** | 个人月历和事件，可在侧栏显示迷你月历 |
| **Resend** | 配置个人 Resend API Key 后通过 Resend 发信；Full access Key 可自动配置收件 Webhook |

扩展不会增加新的主机或域名。详见[中文扩展文档](docs/zh-CN/extensions.md)。

## 快速开始

```bash
pnpm install
pnpm dev
```

本地开发会以 `alice@example.com`（管理员）登录。打开 <http://localhost:5173/admin> 添加域名和邮箱。本地发信为模拟行为，扩展位于右上角九点菜单。

## 环境要求

- Node.js 24 及以上，pnpm 12 及以上；`.nvmrc` 固定 Node 24
- Cloudflare 帐号，并将域名 DNS 托管在 Cloudflare
- 每个邮件域名都启用 Email Routing 和 Email Service
- 除本地开发外，注册必须使用管理员生成的邀请码；密码登录不依赖 Cloudflare Access

小型或评估部署可从 Workers Free 开始。Free 计划只能发往已验证目标地址；向任意收件人发信需要 Workers Paid。完整费用表见[中文部署文档](docs/zh-CN/deploying.md#计划与费用)。

`pnpm run deploy` 会在部署前创建投递事件队列和死信队列，因此新安装不需要单独执行队列命令。

## 浏览器支持

支持当前及上一个主要版本的 Chrome、Edge、Firefox 和 Safari。Chrome / Edge 可安装为应用；iPhone / iPad 请使用“分享 → 添加到主屏幕”。iOS 通知需要 iOS 16.4 及以上且从已安装应用打开。详见[中文部署文档](docs/zh-CN/deploying.md#浏览器支持)。

## 支持

- 问题与建议：提交 [GitHub Issue](https://github.com/bit-cook/EdgeMail/issues)
- 安全问题：请遵循 [SECURITY.md](SECURITY.md)，不要提交公开 Issue
- 缺陷报告内容：参见 [SUPPORT.md](SUPPORT.md)

## 1.0 暂不支持

以下功能不在 upstream 1.x 计划内：

- IMAP、SMTP、JMAP 访问
- PGP / S/MIME 加密或签名
- CardDAV / CalDAV 同步

## 文档

- [中文文档目录](docs/zh-CN/README.md)
- [部署](docs/zh-CN/deploying.md)：安装、限制、备份
- [开发](docs/zh-CN/development.md)：代码结构、本地开发、测试、演示
- [使用邮箱](docs/zh-CN/using.md)：操作、搜索语法、延后、过滤器、联系人、扩展、PWA、快捷键
- [扩展](docs/zh-CN/extensions.md)：七个可选功能及开启方式
- [架构](docs/zh-CN/architecture.md)：收信、发信、安全渲染与安全机制
- [AI Assistant](docs/zh-CN/ai-assistant.md)：服务商、密钥和提示词
- [MCP Server](docs/zh-CN/mcp.md)：从 Claude Code、Cursor 等客户端使用邮箱
- [API](docs/api.md)：HTTP 接口英文参考
- [Release 1.0](docs/release-1.0.md)：upstream 发布、升级、回滚和备份演练英文参考
- [Changelog](CHANGELOG.md)：各版本变更
- [Agent Skills](skills/README.md)：使用 `npx skills add` 安装项目和扩展技能

## 技术栈

React 19 + React Router（Framework Mode） · Tailwind v4 + shadcn/ui · TanStack Query · Hono + Zod · Durable Objects（SQLite）+ Drizzle · R2 · Vitest Workers Runtime

## 上游与许可证

EdgeMail 基于 [Prastavna/cfw-mailbox](https://github.com/Prastavna/cfw-mailbox) v1.0.0，并参考 Cloudflare 的 [agentic-inbox](https://github.com/cloudflare/agentic-inbox)。本项目遵循 Apache License 2.0，详见 [LICENSE](LICENSE)。变更记录见 [CHANGELOG.md](CHANGELOG.md)，安全报告遵循 [SECURITY.md](SECURITY.md)。
