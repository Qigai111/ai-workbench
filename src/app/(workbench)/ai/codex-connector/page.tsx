"use client";

import { useState } from "react";
import Link from "next/link";
import { apiRequest, useApi } from "@/components/ClientPage";
import { quotaIsStale, type ConnectorMode, type ConnectorState, type QuotaReport } from "@/lib/codex-connector";

const endpoint = "/api/codex-connector";
const dateFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short" });
const format = (value: string) => dateFormat.format(new Date(value));
const modeTitle = { mock: "模拟额度", local: "个人 Codex 额度" };

function Quota({ report, now }: { report: QuotaReport; now: number }) {
  const { quota, sampledAt } = report;
  const stale = quotaIsStale(sampledAt, now);
  const credits = quota.credits?.unlimited === true ? "无限额" : quota.credits?.balance ?? "未知";
  return <>
    <p className="resource-sub">{stale ? "快照已过期 · " : ""}上次采样 {format(sampledAt)}（北京时间）</p>
    <p className="resource-sub">套餐 {quota.plan === "plus" ? "Plus" : "未知"} · 用量积分 {stale ? "未知" : credits}</p>
    {!quota.limits.length && <p className="resource-sub">当前额度未知</p>}
    {quota.limits.map(({ id, primary, secondary }) => <div className="codex-quota-group" key={id}>
      <p className="resource-sub">{id === "codex" ? "Codex" : id}</p>
      <dl className="resource-metrics">
        {([primary, secondary] as const).map((window, index) => {
          if (!window) return null;
          const used = quotaIsStale(sampledAt, now, window.resetAt) ? null : window.usedPercent;
          const duration = window.durationMinutes;
          const label = duration === 10_080 ? "7 天窗口" : duration && duration % 60 === 0 ? `${duration / 60} 小时窗口` : duration ? `${duration} 分钟窗口` : `窗口 ${index + 1}`;
          return <div key={index}>
            <dt>{label}</dt>
            <dd>{used === null ? "未知" : `剩余 ${Number((100 - used).toFixed(2))}%`}
              <div className="resource-sub">{window.resetAt ? `${format(window.resetAt)} ${Date.parse(window.resetAt) <= now ? "已过重置时间" : "重置"}` : "重置时间未知"}</div>
            </dd>
          </div>;
        })}
      </dl>
    </div>)}
  </>;
}

export default function CodexConnectorPage() {
  const state = useApi<{ enabled: boolean; connectors: ConnectorState[] }>(endpoint, { enabled: false, connectors: [] });
  const [issued, setIssued] = useState<{ mode: ConnectorMode; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const now = new Date().getTime();

  async function manage(mode: ConnectorMode, action: "issue" | "revoke") {
    setBusy(true);
    setIssued(null);
    setMessage("");
    try {
      const result = await apiRequest<{ token?: string }>(endpoint, { method: "POST", body: JSON.stringify({ action, mode }) });
      if (result.token) setIssued({ mode, token: result.token });
      setMessage(action === "issue" ? "新凭据已签发，仅显示这一次。" : "已撤销上报授权。");
      await state.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败");
    } finally { setBusy(false); }
  }

  return <>
    <div className="topbar">
      <div><h1>Codex 本机同步</h1><p className="topbar-copy">从成员设备上报额度快照，仅在本人的工作区查看。</p></div>
      <div className="detail-actions">
        <Link className="button" href="/ai">AI 账户</Link>
        <a className="button" href="https://chatgpt.com/codex/settings/usage" target="_blank" rel="noreferrer">Codex 官方用量</a>
        <button className="button" onClick={() => void state.refresh()}>刷新</button>
      </div>
    </div>
    {state.error && <div className="notice page-error" role="alert">{state.error}</div>}
    {!state.data.enabled && !state.loading && !state.error && <p className="notice page-error">当前实例尚未启用本机同步试点。</p>}
    {message && <p className="notice page-error" role="status">{message}</p>}
    <div className="resource-grid">
      {state.data.connectors.map(({ mode, expiresAt, report }) => {
        const active = Boolean(expiresAt && Date.parse(expiresAt) > now);
        return <section className="resource-card" key={mode}>
          <h2>{modeTitle[mode]}</h2>
          {report ? <Quota report={report} now={now} /> : <p className="resource-sub">暂无快照</p>}
          <p className="resource-footer">{expiresAt ? `上报授权${active ? "有效至" : "已过期于"} ${format(expiresAt)}` : "未授权上报"}</p>
          <div className="detail-actions">
            <button className="button small" disabled={busy || !state.data.enabled} onClick={() => {
              if (!active || window.confirm("签发新凭据会使当前设备凭据失效。继续？")) void manage(mode, "issue");
            }}>{active ? "更换上报凭据" : "签发上报凭据"}</button>
            {expiresAt && <button className="button small danger" disabled={busy} onClick={() => void manage(mode, "revoke")}>撤销上报</button>}
          </div>
          {issued?.mode === mode && <div className="field resource-detail-body">
            <label htmlFor={`token-${mode}`}>复制到本机 setup 的终端提示</label>
            <input id={`token-${mode}`} readOnly autoComplete="off" spellCheck={false} value={issued.token} onFocus={(event) => event.target.select()} />
            <button className="button small" onClick={() => setIssued(null)}>隐藏凭据</button>
          </div>}
        </section>;
      })}
    </div>
  </>;
}
