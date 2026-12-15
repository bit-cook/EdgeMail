# 扩展说明

扩展位于网页右上角九点菜单。每个用户单独开启，设置按用户保存，不按邮箱保存。关闭扩展不会删除已有数据。

## AI Assistant

使用你自己的 AI 服务商：

- 总结会话
- 起草回复
- 改写文字
- 询问邮件内容

配置步骤：

1. 在九点菜单打开 AI Assistant。
2. 选择服务商。
3. 填写 Base URL、API Key 和模型。
4. 保存并启用。

详见 [AI Assistant](ai-assistant.md)。

## Open Tracking

在邮件中插入跟踪图片或链接，记录：

- 图片被获取
- 链接被点击

结果为近似值：邮件应用和隐私代理可能代替用户获取或阻止资源。

需要在 Cloudflare Access 中为 `/t/*` 和 `/c/*` 添加 Bypass 策略，并配置 `TRACKING_SECRET`。

## Templates

保存常用邮件，写信时一键插入。支持变量：

```text
{{name}}
{{first}}
{{email}}
{{company}}
```

可与邮件合并功能结合，向群组或名单发送个性化邮件。

## Follow-ups

发送时选择 2、3 或 7 天提醒。如果对方没有回复，会话会重新出现在跟进列表中。

支持：

- 查看待跟进和已回复
- 清除已回复提醒
- 自定义提醒时间

## Unsubscribe

识别邮件中的 `List-Unsubscribe` 头，并优先使用真正的一键退订链接。

## Calendar

个人月历：

- 创建、编辑和删除事件
- 查看日历邀请
- 将邀请加入日历
- 回复接受、待定或拒绝
- 侧栏迷你月历

日历数据按用户保存。

## Resend

默认收信走 Cloudflare Email Routing，Resend 用于发信：

- 启用后，发信优先使用 Resend。
- Full access Key 会自动创建可选的 `email.received` 收件 Webhook；不配置 MX 时收信仍由 Cloudflare 处理。
- API Key 加密保存，设置按用户同步。
- 管理员可设置全局 `RESEND_API_KEY` 作为默认发信密钥，并用 `RESEND_DOMAINS` 限制只在 Resend 已验证域名生效；未命中时自动回退 Cloudflare Email Service。
- 全局默认密钥只用于发信，不改变 Cloudflare 收信路由。

## Language

切换中文 / English，并同步到你的帐号。默认中文。

## 扩展与权限

扩展未开启时：

- 不向界面添加内容。
- 对应 API 拒绝请求。
- 已有数据继续保留。

扩展不会增加新的主机或域名。
