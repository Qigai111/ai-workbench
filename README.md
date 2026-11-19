# AI Workbench

AI 用量、套餐额度、订阅和任务工作台。支持在本机或云服务器运行，数据保存在 SQLite。

## 快速开始

```bash
npm install
npm run setup                  # 安全生成 .env.local 和本地加密主密钥
npm run user -- add owner      # 输入密码，创建首个登录账户
npm run dev:all                # Web :3100 + Worker
```

浏览器打开 <http://127.0.0.1:3100>。

## 登录与邀请

首个账户继承 `data/workbench.db` 中的已有记录。管理员可在服务器上运行 `npm run user -- add <用户名>` 给新用户创建独立工作区。用 `npm run user -- reset <用户名>` 修改密码并注销该用户的旧会话。

网页默认绑定 `127.0.0.1`。可以用 SSH 隧道访问。对外提供服务时，在受信任的 HTTPS 反向代理后运行，代理保留原始 `Host` 并覆盖 `X-Forwarded-Proto`。生产部署需要 Node.js 22.19 或更新版本。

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

Sub2API 网关（例如鑫旺 Neko API）选择 **AI 资源 → 添加账户 → Sub2API（模型 Key）**，填入 HTTPS 站点根地址或配置中的 `/v1` 地址，再填写该站发放的模型 API Key。Worker 只请求 `GET /v1/usage`，不发起模型推理。卡片显示钱包余额和站点今日实扣，「明细与管理」可查看 Key 的请求数、Token 和按日记录。首页总览基于北京时间的历史采样，按币种汇总各 Key 的实扣，钱包余额单独展示。接口没有返回的数据保持未知。

GLM Coding Plan V2 分开显示 5 小时和周额度的剩余比例，以及 MCP 剩余次数。每项重置时间以智谱接口返回为准。接口未返回的窗口不会推算，也不会与其他额度合并。

**AI 资源 → 用量分析**按 Sub2API 账户查询今日、本周、本月及历史周期。分析统一使用北京时间，周一为自然周首日；请求数、Tokens、实扣只统计站点实际报告的数据，实扣按币种分列。首次成功同步时尝试回填最近 90 天内站点仍可查询的日汇总，并逐日采集模型明细；较多日期可能分批完成，本地历史不随查询窗口滚动删除。账户归档后仍可查看已有历史。GLM Coding Plan 的额度快照不计入分析。

「模型用量与效率」展示每请求 Tokens、按币种计算的每百万 Tokens 观测实扣，以及输入、输出、缓存读写各项的报告值和覆盖天数。两个比率各自汇总同一批字段齐全、分母大于零且已核对的模型日记录，并显示配对天数。观测实扣包含有效样本中的正负实扣，净额大于零时展示比率。

## 数据与备份

- 首个账户的 SQLite 文件为 `data/workbench.db`，其他工作区位于 `data/workspaces/<编号>/workbench.db`。登录账户及会话保存在 `data/identity.db`。
- 手动备份：`./scripts/backup.sh`
- 恢复首个工作区：`./scripts/restore.sh /path/to/workbench.db`
- 默认保留最近 14 份备份；安装自启时会启用每日 `Persistent=true` 备份 timer

备份数据库后必须同时保留 `.env.local` 中的 `AIW_MASTER_KEY`，否则加密保存的中转站凭据无法恢复。

## 检查

```bash
npm run type-check
npm run lint
npm run test
npm run build
```
