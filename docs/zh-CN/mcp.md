# MCP Server

EdgeMail 提供可选 MCP Endpoint，让 Claude Code、Cursor 等客户端读取、搜索、起草和发送邮件。

## 地址

```text
https://mail.example.com/mcp
```

## 认证

MCP 请求需要本地浏览器会话（邮箱 + 密码登录，或 Access 回调转换），或使用应用 API Token。推荐 Access 只保护 `/access/*`，此时命令行客户端可直接携带 API Token 访问 `/mcp`。

推荐为每个客户端创建独立 API Token，并只授予必要权限：

- `mail:read`：读取、搜索、查看附件和导出
- `mail:send`：发送
- `mail:draft`：创建和编辑草稿
- `mail:organize`：标签、过滤器、延后和邮件更改
- `mailboxes:manage`：邮箱设置
- `webhooks:manage`：Webhook
- `admin`：管理权限

API Token 发信默认等待审批。

## Claude Code 配置示例

```json
{
  "mcpServers": {
    "edgemail": {
      "type": "http",
      "url": "https://mail.example.com/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_TOKEN"
      }
    }
  }
}
```

如果客户端通过 Cloudflare Access 登录，则不需要额外 Authorization 头。

## 可用能力

- 列出邮箱
- 列出和搜索会话
- 读取邮件
- 查看附件
- 创建草稿
- 发送草稿
- 添加或移除标签
- 创建 Webhook

## 安全建议

- 不要将 API Token 提交到 Git。
- 为不同客户端使用不同 Token。
- 只授予最小权限。
- 定期撤销不再使用的 Token。
- 发送操作优先保持审批模式。
