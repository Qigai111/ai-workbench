# AI Workbench

个人 AI 订阅、中转站额度和截止日/每周任务工作台。本地 Web 运行，数据保存在 SQLite。

## 快速开始

```bash
npm install
npm run setup                  # 安全生成 .env.local 和本地加密主密钥
npm run dev:all                # Web :3100 + Worker
```

浏览器打开 <http://127.0.0.1:3100>。

## 日常运行

```bash
npm run build
npm run start
npm run worker
```

也可以安装 systemd 用户服务：

```bash
chmod +x scripts/*.sh
./scripts/install-autostart.sh
```

Worker 每 5 秒检查手动刷新请求，并按设置周期同步中转站。New API/One API 账户需要账户级访问凭据；站点地址、凭据、余额与消费数据都只在服务端处理。

Sub2API 网关（例如鑫旺 Neko API）选择 **AI 资源 → 添加账户 → Sub2API（模型 Key）**，填入 HTTPS 站点根地址或配置中的 `/v1` 地址，再填写该站发放的模型 API Key。Worker 只请求 `GET /v1/usage`，不发起模型推理。卡片显示钱包余额和今日实扣，「明细与管理」可查看 Key 的请求数、Token 和按日记录。按日记录和「今日」沿用站点口径，不参与首页按本地日历计算的消费汇总。接口没有返回的数据保持未知。

GLM Coding Plan V2 分开显示 5 小时和周额度的剩余比例，以及 MCP 剩余次数。每项重置时间以智谱接口返回为准。接口未返回的窗口不会推算，也不会与其他额度合并。

**AI 资源 → 用量分析**按 Sub2API 账户查询今日、本周、本月及历史周期。分析统一使用北京时间，周一为自然周首日；请求数、Tokens、实扣只统计站点实际报告的数据，实扣按币种分列。首次成功同步时尝试回填最近 90 天内站点仍可查询的日汇总，并逐日采集模型明细；较多日期可能分批完成，本地历史不随查询窗口滚动删除。账户归档后仍可查看已有历史。GLM Coding Plan 的额度快照不计入分析。

## 数据与备份

- SQLite 文件：`data/workbench.db`
- 手动备份：`./scripts/backup.sh`
- 恢复：`./scripts/restore.sh /path/to/workbench.db`
- 默认保留最近 14 份备份；安装自启时会启用每日 `Persistent=true` 备份 timer

备份数据库后必须同时保留 `.env.local` 中的 `AIW_MASTER_KEY`，否则加密保存的中转站凭据无法恢复。

## 检查

```bash
npm run type-check
npm run lint
npm run test
npm run build
```
