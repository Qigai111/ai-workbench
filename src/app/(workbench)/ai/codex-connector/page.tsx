"use client";

import { useState, useSyncExternalStore } from "react";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { apiRequest, useApi } from "@/components/ClientPage";
import { CodexQuota, formatQuotaTime } from "@/components/CodexQuota";
import type { ConnectorMode, ConnectorState } from "@/lib/codex-connector";

const endpoint = "/api/codex-connector";
const subscribeToOrigin = () => () => {};

function workbenchOrigin(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); } catch { return null; }
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) return null;
  return /^[a-z0-9:.\[\]-]+$/i.test(url.host) ? url.origin : null;
}

export default function CodexConnectorPage() {
  const state = useApi<{ enabled: boolean; connectors: ConnectorState[] }>(endpoint, { enabled: false, connectors: [] });
  const [issued, setIssued] = useState<{ mode: ConnectorMode; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState<ConnectorMode | null>(null);
  const [setupAddress, setSetupAddress] = useState<string | null>(null);
  const browserOrigin = useSyncExternalStore(subscribeToOrigin, () => window.location.origin, () => "");
  const setupUrl = setupAddress ?? browserOrigin;
  const validOrigin = workbenchOrigin(setupUrl);
  const [sshTarget, setSshTarget] = useState("");
  const now = new Date().getTime();

  function buildRunnerCommand(args: string) {
    const findScript = [
      `$dirs = @((Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders' -ErrorAction SilentlyContinue).'{374DE290-123F-4565-9164-39C4925E467B}', "$HOME\\Downloads", "$HOME\\Desktop", 'D:\\Downloads', 'D:\\Download', 'E:\\Downloads', 'E:\\Download', (Get-Location).Path) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) } | Select-Object -Unique`,
      `$file = $dirs | ForEach-Object { Get-ChildItem -LiteralPath $_ -Filter 'ai-workbench-codex-quota*.ps1' -File -ErrorAction SilentlyContinue } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName`,
      `if (-not $file) { $file = (Read-Host 'Drag ai-workbench-codex-quota.ps1 here and press Enter').Trim([char[]]'"'' ') }`,
      `if ($file -and (Test-Path -LiteralPath $file -PathType Leaf)) {`,
      `  Unblock-File -LiteralPath $file -ErrorAction Stop`,
      `  powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $file ${args}`,
      `} else { Write-Warning 'Script not found. Download ai-workbench-codex-quota.ps1 first.' }`,
    ];
    return findScript.join("\n");
  }

  function setupCommand(mode: ConnectorMode) {
    if (!validOrigin) return "";
    return buildRunnerCommand(`-Action setup -Mode ${mode} -WorkbenchUrl '${validOrigin}'`);
  }

  function upgradeTaskCommand(mode: ConnectorMode) {
    return buildRunnerCommand(`-Action install-task -Mode ${mode}`);
  }

  async function manage(mode: ConnectorMode, action: "issue" | "revoke") {
    setBusy(true);
    setIssued(null);
    setMessage("");
    try {
      const result = await apiRequest<{ token?: string }>(endpoint, { method: "POST", body: JSON.stringify({ action, mode }) });
      if (result.token) setIssued({ mode, token: result.token });
      setMessage(action === "issue" ? "上传密钥已生成。请复制后，在 Windows 安装程序的隐藏输入提示中使用。" : "上传密钥已撤销。");
      await state.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败");
    } finally { setBusy(false); }
  }

  async function copyCommand(mode: ConnectorMode, customText?: string, feedback?: string) {
    try {
      await navigator.clipboard.writeText(customText ?? setupCommand(mode));
      setCopied(customText ? null : mode);
      setMessage(feedback ?? "PowerShell 配置命令已复制。");
    } catch {
      setCopied(null);
      setMessage("无法自动复制。请选中下方命令并手动复制。");
    }
  }

  async function copyToken(mode: ConnectorMode, token: string) {
    try {
      await navigator.clipboard.writeText(token);
      setMessage("上传密钥已复制。请粘贴到 PowerShell 的隐藏输入提示中。");
    } catch {
      const field = document.getElementById(`token-${mode}`);
      if (field instanceof HTMLInputElement) { field.focus(); field.select(); }
      setMessage("已选中上传密钥，按 Ctrl+C 复制，再粘贴到 PowerShell 隐藏输入提示中。");
    }
  }

  async function copyWindowsTunnel() {
    const target = sshTarget.trim();
    if (target.length > 200 || !/^(?:[a-z0-9_][a-z0-9_.-]*@)?[a-z0-9][a-z0-9.-]*$/i.test(target)) {
      setMessage("请输入已获准登录爱之家服务器的 SSH 用户和主机，例如 ubuntu@server.example.com。");
      return;
    }
    const command = `ssh.exe -N -o ExitOnForwardFailure=yes -L 127.0.0.1:13100:127.0.0.1:3100 '${target}'`;
    setSetupAddress("http://127.0.0.1:13100");
    setCopied(null);
    try {
      await navigator.clipboard.writeText(command);
      setMessage("隧道命令已复制。先在 Windows 的另一个 PowerShell 窗口运行并保持开启，再运行配置命令。");
    } catch {
      setMessage(`请先在 Windows 的另一个 PowerShell 窗口运行并保持开启：${command}`);
    }
  }

  return <>
    <WorkspaceHeader area="ai">
        <a className="button" href="https://chatgpt.com/codex/settings/usage" target="_blank" rel="noreferrer">Codex 官方用量</a>
        <button className="button" onClick={() => void state.refresh()}>刷新</button>
    </WorkspaceHeader>
    {state.error && <div className="notice page-error" role="alert">{state.error}</div>}
    {state.loading && <p className="empty" role="status">正在读取额度快照…</p>}
    {!state.data.enabled && !state.loading && !state.error && <p className="notice page-error">当前实例尚未启用本机同步试点。</p>}
    {message && <p className="notice page-error" role="status">{message}</p>}
    <div className="resource-grid">
      {state.data.connectors.map(({ mode, expiresAt, report }) => {
        const active = Boolean(expiresAt && Date.parse(expiresAt) > now);
        return <section className="resource-card" key={mode}>
          <h2>{mode === "local" ? "个人 Codex 额度" : "模拟额度"}</h2>
          <p className="resource-sub">{mode === "local" ? "从本机 Codex 定时读取额度窗口，并汇总最近 8 天本地会话的请求数与 Tokens。" : "用于验证安装和上传流程。"}</p>
          {report ? <CodexQuota report={report} now={now} /> : <p className="resource-sub">等待电脑首次上传额度</p>}
          <p className="resource-footer">{expiresAt ? `上传密钥${active ? "有效至" : "已过期于"} ${formatQuotaTime(expiresAt)}` : "尚未生成上传密钥"}</p>
          <div className="detail-actions">
            <button className="button small primary" disabled={busy || !state.data.enabled} onClick={() => {
              if (!active || window.confirm("生成新上传密钥会立即使旧密钥失效。旧密钥还没配置到电脑时，可以继续。是否生成？")) void manage(mode, "issue");
            }}>{active ? "生成新的上传密钥" : "生成上传密钥"}</button>
            {expiresAt && <button className="button small danger" disabled={busy} onClick={() => void manage(mode, "revoke")}>撤销上传密钥</button>}
          </div>
          {issued?.mode === mode && <div className="field resource-detail-body">
            <label htmlFor={`token-${mode}`}>一次性显示的上传密钥，请复制到 PowerShell 的隐藏输入提示</label>
            <input id={`token-${mode}`} readOnly autoComplete="off" spellCheck={false} value={issued.token} onFocus={(event) => event.target.select()} />
            <div className="detail-actions">
              <button className="button small" onClick={() => void copyToken(mode, issued.token)}>复制上传密钥</button>
              <button className="button small" onClick={() => setIssued(null)}>隐藏密钥</button>
            </div>
          </div>}
          {state.data.enabled && <div className="notice connector-guide">
            <h3>Windows 配置步骤</h3>
            <div className="connector-guide-body">
            <a className="button small" href={`${endpoint}/download`}>下载 Windows 配置程序</a>
            <ol>
              <li>点击上方按钮下载脚本。命令会自动从系统下载目录、<code>Downloads</code>、<code>D/E:\Download(s)</code> 及桌面查找最新的 <code>ai-workbench-codex-quota*.ps1</code>（即使带 <code>(1)</code> 也能自动识别）；若保存在其它目录，运行后按提示将文件拖入窗口回车即可。</li>
              <li>在运行 Codex 的 Windows 电脑上打开 PowerShell，运行下面整段命令。需安装官方 Codex CLI，见<a className="text-link" href="https://developers.openai.com/codex/cli" target="_blank" rel="noreferrer">官方安装说明</a>。</li>
              <li>首次配对提示输入密钥时，回到本页生成并复制上传密钥，再粘贴到隐藏输入提示。</li>
              <li>配置完成后会自动注册 <strong>每 15 分钟后台计划任务</strong>，持续同步 5 小时/7 天额度与本地会话用量（不消耗模型额度，无需再手敲 <code>$aiw-codex-quota</code>）。</li>
            </ol>
            {active && mode === "local" && (
              <div className="field">
                <label htmlFor={`codex-windows-upgrade-${mode}`}>已配对电脑一键升级（启用 15 分钟自动同步 + 用量上报，免重配密钥）</label>
                <textarea id={`codex-windows-upgrade-${mode}`} className="connector-command" rows={5} readOnly value={upgradeTaskCommand(mode)} onFocus={(event) => event.currentTarget.select()} />
                <div className="detail-actions">
                  <button className="button small primary" onClick={() => void copyCommand(mode, upgradeTaskCommand(mode), "Windows 升级命令已复制，下载新版脚本后在 PowerShell 运行即可。")}>复制升级命令</button>
                </div>
              </div>
            )}
            <div className="field">
              <label htmlFor={`codex-workbench-url-${mode}`}>Windows 可访问的爱之家站点地址</label>
              <input id={`codex-workbench-url-${mode}`} type="url" spellCheck={false} value={setupUrl} onChange={(event) => { setSetupAddress(event.target.value); setCopied(null); }} />
            </div>
            {!validOrigin && <p className="secondary-text">请输入 HTTPS 根地址或本机 SSH 隧道地址。</p>}
            <label className="secondary-text" htmlFor={`codex-windows-setup-${mode}`}>PowerShell 配置命令</label>
            <textarea id={`codex-windows-setup-${mode}`} className="connector-command" rows={5} readOnly value={setupCommand(mode)} onFocus={(event) => event.currentTarget.select()} />
            <button className="button small" disabled={!validOrigin} onClick={() => void copyCommand(mode)}>{copied === mode ? "已复制 PowerShell 命令" : "复制 PowerShell 命令"}</button>
            <details className="connector-tunnel">
              <summary>通过 Windows SSH 隧道连接</summary>
              <p className="secondary-text">Linux 电脑上的 localhost 隧道不能给 Windows 使用。在运行 Codex 的 Windows 电脑上，使用自己的 SSH 登录权限创建隧道；不要复制其他电脑的私钥。</p>
              <div className="field">
                <label htmlFor={`codex-ssh-target-${mode}`}>有权访问爱之家服务器的 SSH 用户和主机</label>
                <input id={`codex-ssh-target-${mode}`} value={sshTarget} onChange={(event) => setSshTarget(event.target.value)} placeholder="ubuntu@server.example.com" autoComplete="off" />
              </div>
              <button className="button small" disabled={!sshTarget.trim()} onClick={() => void copyWindowsTunnel()}>复制 Windows 隧道命令</button>
              <p className="secondary-text">在 Windows 的另一 PowerShell 窗口运行并保持命令开启。网站地址会设置为 <code>http://127.0.0.1:13100</code>。</p>
            </details>
            </div>
          </div>}
        </section>;
      })}
    </div>
  </>;
}
