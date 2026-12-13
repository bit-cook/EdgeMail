# Release 1.0 说明

本文对应 upstream cfw-mailbox 1.0 的升级与运维要点。EdgeMail 已升级到该版本并保留定制功能。

## 版本兼容性

1.0 是受支持的 1.x 系列起点。在 1.x 内：

- HTTP API、MCP 工具和存储数据保持当前结构。
- 删除或破坏性变更会等待 major release。
- 数据库变更为前向兼容，并在首次使用时自动应用。
- `wrangler.jsonc` 属于版本的一部分，代码和配置应一起部署。
- 不支持降级；需要回滚时从备份恢复。

## 升级前

1. 备份源码。
2. 备份 R2 数据。
3. 备份 `ENCRYPTION_KEY`。
4. 备份 Access 应用和策略。
5. 记录当前 Worker 版本。
6. 确认队列已创建。

## 升级步骤

```bash
pnpm install
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build
pnpm run deploy
```

部署后访问 `/admin`，确认设置检查清单全部通过。

## 数据库迁移

- Mailbox Durable Object：v33
- Registry Durable Object：v17

迁移自动执行，不需要手动运行 SQL。

## 备份演练

定期执行：

1. 创建快照。
2. 下载 ZIP 备份。
3. 在测试邮箱中恢复。
4. 验证邮件、标签和附件。
5. 记录恢复耗时和问题。

## 回滚策略

由于不支持数据库降级，回滚应优先采用：

- 从快照恢复数据。
- 重新部署已知稳定版本。
- 使用备份的 Access 配置恢复入口。

不要直接覆盖数据库结构。

## 更新检查

高级页面会显示当前版本，并在有新 final release 时提示。不会把 prerelease 当作稳定更新。

如需关闭：

```text
UPDATE_CHECK=off
```

## EdgeMail 定制

EdgeMail 在 upstream 1.0 上增加：

- 中文 / English 界面
- 默认中文
- EdgeMail 品牌
- Access 登录修复
- 设置页滚动修复
- 管理员自动跳转
- 中文文档
