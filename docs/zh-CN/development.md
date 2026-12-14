# 开发指南

## 快速开始

```bash
pnpm install
pnpm dev
```

打开 `http://localhost:5173`。本地开发默认以 `alice@example.com`（管理员）登录，发信为模拟行为。

管理后台：

```text
http://localhost:5173/admin
```

## 常用命令

```bash
pnpm dev          # 本地开发
pnpm run build    # 生产构建
pnpm run typecheck
pnpm run lint
pnpm test         # 单元 / 集成测试
pnpm run test:e2e # Playwright E2E
pnpm run preview  # 预览生产构建
pnpm run deploy   # 创建队列并部署
```

演示模式：

```bash
pnpm run dev:demo
pnpm run build:demo
```

## 代码结构

```text
app/
  components/       React 组件
  lib/              前端逻辑、API、i18n、PWA
  routes/           React Router 页面
  demo/             纯浏览器演示数据
extensions/
  ai/               AI Assistant
  calendar/         日历
  followups/        跟进提醒
  language/         语言扩展
  tracking/         打开跟踪
  unsubscribe/      退订
workers/
  api/              HTTP API
  auth/             Access 与身份校验
  email/            收信、发信、解析、导入导出
  mailbox/          Mailbox Durable Object
  registry/         Registry Durable Object
  mcp/              MCP Endpoint
  push/             Web Push
  webhooks/         Webhook 投递
shared/             前后端共享类型和工具
test/               Workers Runtime 测试
e2e/                Playwright 测试
docs/               文档
```

## 国际化

- 默认语言为中文。
- 翻译字典位于 `app/lib/i18n.tsx`。
- React 组件使用 `useI18n()` 返回的 `t()`。
- 非 React 模块（socket 回调、toast 辅助函数）使用 `translate()`。
- 动态 key 必须确保字典中存在对应英文原句。

添加新文案时：

1. 在组件中使用 `t("English source")`。
2. 在 `zh` 字典中添加中文翻译。
3. 运行 `pnpm run typecheck` 和 `pnpm run lint`。
4. 在浏览器中切换中文 / English 验证。

## 数据库迁移

- Mailbox 迁移位于 `workers/mailbox/`。
- Registry 迁移位于 `workers/registry/`。
- 迁移应为前向兼容，并在首次使用时自动执行。
- 修改 schema 后运行迁移相关测试。

## 测试

测试运行在 Cloudflare Workers Runtime 中，覆盖：

- API 与权限
- 收信和发信
- 邮件操作
- 扩展
- 数据库迁移
- 安全与隔离
- 备份和恢复

```bash
pnpm test
```

## 构建与部署

```bash
pnpm run build
pnpm run deploy
```

部署前确认：

- `wrangler.jsonc` 中的路由、Bucket、Durable Object 和队列正确。
- Secrets 已配置。
- Access 应用与策略已配置。
- 邮件域名已启用 Email Routing 和 Email Service。

## 提交规范

建议提交信息使用英文或中文均可，但应说明：

- 修复了什么问题
- 增加了什么功能
- 是否涉及数据库迁移或部署配置

不要提交：

- `.dev.vars`
- `.env`
- `node_modules`
- `build`
- `.wrangler`
- `.workbuddy`
- `.edgemail-secrets`
- 任何 API Token、加密密钥或私人凭据
