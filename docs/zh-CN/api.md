# API 中文摘要

完整接口定义见 [英文 API 文档](../api.md)。本文覆盖最常用接口。

## 认证

API 位于 `/api`，可使用：

- 邮箱 + 密码登录后的 HttpOnly `cfw_session` 会话
- Cloudflare Access 回调转换后的本地会话
- `Authorization: Bearer` API Token

注册必须提供管理员邀请码，不能公开注册。常用认证接口：

```text
POST /auth/login       { email, password }
POST /auth/register    { email, password, code }
POST /auth/logout      { access? }
GET  /access/login
GET  /access/callback
```

```text
Authorization: Bearer YOUR_API_TOKEN
```

## 当前用户

```http
GET /api/me
```

返回当前用户、管理员状态和可访问邮箱。

## 邮箱

```http
GET /api/mailboxes
GET /api/mailboxes/{mailboxId}/settings
PATCH /api/mailboxes/{mailboxId}/settings
```

## 会话

```http
GET /api/mailboxes/{mailboxId}/threads?label=INBOX&limit=50
GET /api/mailboxes/{mailboxId}/threads/{threadId}
```

常用 label：

- `INBOX`
- `STARRED`
- `SENT`
- `DRAFT`
- `TRASH`
- `SPAM`
- `ALL`

## 搜索

```http
GET /api/mailboxes/{mailboxId}/threads?label=SEARCH&q=from:alice@example.com
```

## 邮件操作

```http
POST /api/mailboxes/{mailboxId}/threads/modify
POST /api/mailboxes/{mailboxId}/messages/modify
POST /api/mailboxes/{mailboxId}/threads/delete
POST /api/mailboxes/{mailboxId}/threads/snooze
POST /api/mailboxes/{mailboxId}/threads/unsnooze
POST /api/mailboxes/{mailboxId}/threads/{threadId}/assign
```

批量修改示例：

```json
{
  "threadIds": ["thread-id"],
  "addLabelIds": ["STARRED"],
  "removeLabelIds": ["UNREAD"]
}
```

## 草稿与发送

```http
POST /api/mailboxes/{mailboxId}/drafts
GET /api/mailboxes/{mailboxId}/drafts/{draftId}
PATCH /api/mailboxes/{mailboxId}/drafts/{draftId}
POST /api/mailboxes/{mailboxId}/drafts/{draftId}/send
DELETE /api/mailboxes/{mailboxId}/drafts/{draftId}
```

## 联系人

```http
GET /api/mailboxes/{mailboxId}/contacts
POST /api/mailboxes/{mailboxId}/contacts
PATCH /api/mailboxes/{mailboxId}/contacts/{contactId}
DELETE /api/mailboxes/{mailboxId}/contacts/{contactId}
```

## 扩展

```http
GET /api/extensions
GET /api/extensions/ai
PUT /api/extensions/ai
GET /api/extensions/calendar
PUT /api/extensions/calendar
GET /api/extensions/language
PUT /api/extensions/language
```

## 管理接口

```http
GET /api/admin/setup
GET /api/admin/health
GET /api/admin/jobs
GET /api/admin/domains
GET /api/admin/mailboxes
GET /api/admin/users
```

管理接口需要管理员权限或具有 `admin` scope 的 API Token。

## Webhook

```http
GET /api/mailboxes/{mailboxId}/webhooks
POST /api/mailboxes/{mailboxId}/webhooks
DELETE /api/mailboxes/{mailboxId}/webhooks/{webhookId}
```

Webhook 请求使用 `v1=<hex HMAC-SHA256>` 签名。

## 分页

列表接口通常支持：

- `limit`：每页数量
- `cursor`：下一页游标

响应中的 `nextCursor` 非空时，可继续请求下一页。

## 错误

错误响应使用统一 JSON 结构：

```json
{
  "error": "错误说明"
}
```

常见状态码：

- `400`：请求参数错误
- `401`：未认证
- `403`：无权限
- `404`：资源不存在
- `409`：版本冲突
- `429`：请求过于频繁
