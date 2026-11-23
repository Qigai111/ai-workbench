# Codex 本机额度同步试点

成员继续使用 Codex 桌面端。桌面的本地项目定时任务通过 `$aiw-codex-quota` 调用本机 MCP。本机程序查询额度并直接上报到 Workbench。任务记录只收到上报状态和采样时间。

Workbench 的「AI 账户 → Codex 本机同步」分开展示模拟快照和个人 Codex 快照。每个模式、每位成员各有一份最新快照和一个有效期为 30 天的上报凭据。换发会使旧凭据失效，撤销保留上次快照。快照仅本人可见。窗口过了重置时间或快照超过 24 小时后，当前可用量显示「未知」。

## 1. 连接隔离 Workbench

试点接收端由 Web 进程的 `AIW_CODEX_CONNECTOR_ENABLED=true` 启用，默认关闭。测试时可以新建空目录，使用独立账号和端口。在仓库目录运行以下命令（macOS 或 Linux）。

```bash
export AIW_DATA_DIR="$(mktemp -d)"
export AIW_CODEX_CONNECTOR_ENABLED=true
npm ci
npm run user -- add quota-test
npm run dev -- --port 3119
```

打开 `http://127.0.0.1:3119/ai/codex-connector`，用测试账号登录，从「模拟额度」签发凭据。Worker 无需启动。跨机器测试时，Workbench 地址使用 HTTPS，或使用已有的 SSH 隧道连到本机回环地址。

## 2. 验证模拟上报

在运行 Codex 桌面端的电脑上检出同一版本，安装 Node.js 22.19 或更新版本，在仓库目录执行 `npm ci`。在终端提示中粘贴页面签发的上报凭据。

```bash
npm run codex-connector -- setup mock http://127.0.0.1:3119
npm run codex-connector -- sync mock
```

收到 `stored` 后，页面的「模拟额度」应显示短窗口剩余 76%、长窗口剩余 58%、积分未知。配置默认写入 `~/.ai-workbench-codex/mock.json`，操作系统用户应独占该目录。需要隔离本机配置时，可让 setup、sync 和 MCP 在同一个 `AIW_CODEX_CONNECTOR_DIR` 绝对路径下运行。

## 3. 从 Codex 桌面端验证定时任务

在桌面端打开该仓库作为可信本地项目，让它发现 `.agents/skills/aiw-codex-quota/SKILL.md`。在本机 Codex 用户配置 `~/.codex/config.toml` 中添加以下内容，并把占位路径改为实际绝对路径。Windows 路径可在 TOML 中使用单引号。如果 setup 使用了隔离配对目录，在同一 MCP 配置下添加 `env = { AIW_CODEX_CONNECTOR_DIR = '/absolute/path/to/pairing' }`。

```toml
[mcp_servers.aiw-codex-quota]
command = '/absolute/path/to/node'
args = ['--no-warnings', '--import', 'tsx', '/absolute/path/to/ai-workbench/scripts/codex-connector.ts', 'mcp', 'mock']
cwd = '/absolute/path/to/ai-workbench'
enabled_tools = ['sync_codex_quota']
```

打开新的桌面 Codex 对话，发送 `$aiw-codex-quota 同步一次`，确认页面收到新快照。同一个本地项目下创建独立定时任务，任务内容使用同一句话，安排几分钟后运行。保持电脑开机、应用运行。观察 Workbench 收到的采样时间是否推进，以及任务是否停在工具授权。需要预先授权时，只在客户端给这个上报工具授权，并遵守当前审批策略。测试完成后可以将频率改为每 6 小时一次，或在桌面的「已安排」暂停任务。[Codex 定时任务文档](https://developers.openai.com/codex/app/automations) · [MCP 配置文档](https://developers.openai.com/codex/mcp)

## 4. 用自己的 Plus 验证真实额度

在 OpenAI 支持地区，使用已登录 Plus 的桌面端测试设备。先在终端用 `codex login status` 检查官方 CLI 是否识别到 ChatGPT 登录。若桌面与 CLI 的登录状态没有共享，可在同一台电脑用官方 `codex login` 浏览器流程登录该账户。Windows 上如果只安装了 npm 的 `.cmd` 包装器，请在 setup 命令末尾填写官方原生 `codex.exe` 的绝对路径。

从 Workbench 的「个人 Codex 额度」签发专用凭据。配对时本机用 Codex App Server 确认可读取额度，并记录登录账号的本机指纹。切换账号后需恢复原登录或重新配对。固定使用配对时所在的 Codex 主机和配置。若本机使用自定义 `CODEX_HOME`，让终端和桌面 MCP 保持相同的 Codex 配置环境。

```bash
npm run codex-connector -- setup local https://your-workbench.example
npm run codex-connector -- sync local
```

在 Workbench 查看额度窗口和重置时间，并与同一账户的[官方 Codex Usage](https://chatgpt.com/codex/settings/usage)对照。官方响应省略用量积分时，页面显示「未知」。切换到真实上报时，将 MCP 配置末尾的 `mock` 改为 `local`，重启或重新加载桌面 MCP 配置，再运行一次手动任务和定时任务。

OpenAI 的 App Server 认证文档限制商业或托管服务使用该认证。此试点在成员本机调用 App Server，Workbench 只接收最小快照。扩大试点前需核对最终部署形态的授权范围。应使用官方登录流程，不读取或搬运 `auth.json`、浏览器 Cookie、OAuth token、会话或代码。[App Server 认证说明](https://learn.chatgpt.com/docs/app-server#auth-endpoints)

## 停止上报与命令行验证

在 Workbench 撤销当前模式的凭据，同时暂停桌面定时任务。可以删除对应的本机配对文件。额度耗尽时，Codex 定时任务可能无法启动模型来调用 MCP。可单独运行已配对的 `npm run codex-connector -- sync local` 检查读取链路，此命令不发起模型对话。
