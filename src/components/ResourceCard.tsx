import { ChevronDown, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import type { Account, AdapterName } from "@/lib/types";
import { Sub2ApiUsage } from "@/components/Sub2ApiUsage";

const adapterLabels: Record<AdapterName, string> = { sub2api: "Sub2API", glmcoding: "GLM Coding Plan", opencodego: "OpenCode Go", newapi: "New API", oneapi: "One API", manual: "手动" };

function displayQuota(value: number | null, quotaPerUnit: number | null, currency: string): string {
  if (value === null) return "未知";
  if (quotaPerUnit && quotaPerUnit > 0) return `${currency} ${(value / quotaPerUnit).toFixed(2)}`;
  return `${value.toLocaleString()} units`;
}

function formatReset(iso: string | null): string {
  if (!iso) return "未知";
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? `重置 ${date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`
    : `重置 ${date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })}`;
}

function PlanBar({ label, usedPercent, resetAt }: { label: string; usedPercent: number | null; resetAt: string | null }) {
  const remaining = usedPercent == null ? null : Math.max(0, 100 - usedPercent);
  const tone = remaining == null ? "" : remaining <= 10 ? " critical" : remaining <= 30 ? " warning" : "";
  return <div className="plan-row">
    <div className="plan-row-head"><span className="plan-label">{label}</span><strong className={`plan-percent${tone}`}>{remaining == null ? "未知" : `剩 ${remaining}%`}</strong></div>
    <div className="plan-bar" aria-hidden="true"><div className={`plan-bar-fill${tone}`} style={{ width: `${remaining ?? 0}%` }} /></div>
    {resetAt && <div className="plan-row-foot">{formatReset(resetAt)}</div>}
  </div>;
}

export function ResourceCard({ account, onRefresh, children }: { account: Account; onRefresh: (account: Account) => void; children?: ReactNode }) {
  const usage = account.usage;
  const isSub2Api = account.adapter === "sub2api";
  const sub2apiUsage = account.sub2apiUsage;
  const isPlanWindow = usage?.source !== "manual" && (account.adapter === "glmcoding" || account.adapter === "opencodego");
  const syncStatus = isSub2Api ? sub2apiUsage?.status : usage?.status;
  const status = syncStatus === "error" ? "error" : syncStatus === "stale" || syncStatus === "partial" ? "stale" : "";
  const statusLabel = status === "error" ? "同步失败" : status === "stale" ? "数据不完整" : usage?.source === "manual" ? "手动录入" : usage?.source === "estimate" ? "估算" : syncStatus ? "更新于" : "等待同步";
  const sampledAt = isSub2Api ? sub2apiUsage?.sampledAt : usage?.updatedAt;
  const monthlyUsed = usage?.planRemainingQuota == null ? null : 100 - usage.planRemainingQuota;
  return <article className="resource-card" aria-label={account.name}>
    <div className="resource-top">
      <div><h3 className="resource-name">{account.name}</h3><div className="resource-sub">{adapterLabels[account.adapter]}{usage?.planTier ? ` · ${usage.planTier}` : ""}</div></div>
      {account.adapter !== "manual" && <button type="button" className="icon-button" onClick={() => onRefresh(account)} title="刷新用量" aria-label={`刷新 ${account.name} 用量`}><RefreshCw size={15} /></button>}
    </div>
    {isSub2Api ? <Sub2ApiUsage usage={sub2apiUsage} /> : isPlanWindow ? (
      <div className="resource-windows">
        <PlanBar label="5 小时窗口" usedPercent={usage?.rollingPercent ?? null} resetAt={usage?.rollingResetAt ?? null} />
        <PlanBar label="本周额度" usedPercent={usage?.weeklyPercent ?? null} resetAt={usage?.weeklyResetAt ?? null} />
        {account.adapter === "opencodego" && <PlanBar label="本月额度" usedPercent={monthlyUsed} resetAt={usage?.planResetAt ?? null} />}
      </div>
    ) : (
      <dl className="resource-metrics">
        <div><dt>当前余额</dt><dd>{displayQuota(usage?.balanceQuota ?? null, account.quotaPerUnit, account.currency)}</dd></div>
        <div><dt>今日消耗</dt><dd>{displayQuota(usage?.consumedQuota ?? null, account.quotaPerUnit, account.currency)}</dd></div>
        {usage?.planRemainingQuota != null && <div><dt>套餐剩余</dt><dd>{displayQuota(usage.planRemainingQuota, account.quotaPerUnit, account.currency)}</dd></div>}
      </dl>
    )}
    <div className="resource-footer">
      <span className={`resource-status ${status}`}>
        {statusLabel}{sampledAt && (status !== "error" || (isSub2Api && sub2apiUsage?.snapshot)) && <>{status === "error" ? " · 上次更新 " : statusLabel === "更新于" ? " " : " · "}<time dateTime={sampledAt}>{new Date(sampledAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></>}
      </span>
      {!isPlanWindow && usage?.planResetAt && <span>{formatReset(usage.planResetAt)}</span>}
    </div>
    {children && <details className="resource-details">
      <summary>明细与管理 <ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="resource-detail-body">{children}</div>
    </details>}
  </article>;
}
