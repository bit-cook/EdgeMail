# AI Assistant

AI Assistant 使用你自己的 AI 服务商，不会将邮件发送到 WorkBuddy 或 Cloudflare 的共享模型。

## 支持的服务商

- OpenAI
- OpenAI Compatible
- Anthropic
- Google

也可以使用任何兼容 OpenAI API 的服务商。

## 配置

1. 打开右上角九点菜单。
2. 进入 AI Assistant 设置。
3. 选择服务商。
4. 填写 Base URL。
5. 填写 API Key。
6. 选择或填写模型名称。
7. 保存并启用。

常见配置：

| 服务商 | Base URL 示例 |
|---|---|
| OpenAI | `https://api.openai.com/v1` |
| OpenRouter | `https://openrouter.ai/api/v1` |
| 本地兼容服务 | `http://localhost:11434/v1` |

## 功能

- 总结会话
- 起草回复
- 改写文字
- 询问邮件内容
- 在写信窗口生成文本

## 密钥安全

- API Key 加密保存。
- 不要将 API Key 写入仓库。
- 如需轮换密钥，直接在设置中更新。
- `ENCRYPTION_KEY` 必须妥善备份，否则无法解密已有密钥。

## 隐私

邮件内容仅在你主动使用 AI 功能时发送到你配置的服务商。关闭扩展后，AI 功能停止工作，但配置和数据仍会保留。
