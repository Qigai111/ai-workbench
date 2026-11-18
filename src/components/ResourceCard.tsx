import { RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Account } from "@/lib/types";
import { Sub2ApiUsage } from "@/components/Sub2ApiUsage";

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
  if (usedPercent === null) return null;
  const remaining = Math.max(0, 100 - usedPercent);
  const tone = usedPercent >= 90 ? "var(--red)" : usedPercent >= 70 ? "var(--amber)" : "var(--green)";
  return <div className="plan-row"><div className="plan-row-head"><span className="plan-label">{label}</span><span className="plan-percent">{usedPercent}% · 剩 {remaining}%</span></div><div className="plan-bar"><div className="plan-bar-fill" style={{ width: `${usedPercent}%`, background: tone }} /></div><div className="plan-row-foot">{formatReset(resetAt)}</div></div>;
}

export function ResourceCard({ account, onRefresh, showHistory = false }: { account: Account; onRefresh: (account: Account) => void; showHistory?: boolean }) {
  const usage = account.usage;
  const isSub2Api = account.adapter === "sub2api";
  const sub2apiUsage = account.sub2apiUsage;
  const isPlanWindow = usage?.source === "plan_window";
  const syncStatus = isSub2Api ? sub2apiUsage?.status : usage?.status;
  const status = syncStatus === "error" ? "error" : syncStatus === "stale" || syncStatus === "partial" ? "stale" : "";
  const statusLabel = status === "error" ? "同步失败" : status === "stale" ? "数据不完整" : usage?.source === "manual" ? "手动数据" : syncStatus ? "已同步" : "等待同步";
  const sourceLabel = isSub2Api ? "站点用量" : usage?.source === "stat" ? "API 统计" : usage?.source === "estimate" ? "估算值" : usage?.source === "manual" ? "手动录入" : usage?.source === "plan_window" ? "套餐窗口" : usage?.source === "unknown" ? "暂无来源" : "";
  const sampledAt = isSub2Api ? sub2apiUsage?.sampledAt : usage?.updatedAt;
  const monthlyUsed = isPlanWindow && usage?.planRemainingQuota !== null ? 100 - (usage?.planRemainingQuota ?? 0) : null;
  return <div className="resource-card">
    <div className="resource-top">
      <div><div className="resource-name">{account.name}</div><div className="resource-sub">{isSub2Api ? "Sub2API · 模型 Key" : `${account.adapter.toUpperCase()} · ${account.currency}`}{usage?.planTier ? ` · ${usage.planTier}` : ""}</div></div>
      <div className={`resource-status ${status}`}><span className="dot" style={{ background: status === "error" ? "var(--red)" : status === "stale" ? "var(--amber)" : undefined }} />{statusLabel}</div>
    </div>
    {isSub2Api ? <Sub2ApiUsage usage={sub2apiUsage} showHistory={showHistory} /> : isPlanWindow ? (
      <div className="resource-windows">
        <PlanBar label="5 小时窗口" usedPercent={usage?.rollingPercent ?? null} resetAt={usage?.rollingResetAt ?? null} />
        <PlanBar label="本周额度" usedPercent={usage?.weeklyPercent ?? null} resetAt={usage?.weeklyResetAt ?? null} />
        <PlanBar label="本月额度" usedPercent={monthlyUsed} resetAt={usage?.planResetAt ?? null} />
      </div>
    ) : (
      <div className="resource-numbers">
        <div><div className="resource-number-label">今日消耗</div><div className="resource-number-value">{displayQuota(usage?.consumedQuota ?? null, account.quotaPerUnit, account.currency)}</div></div>
        <div><div className="resource-number-label">当前余额</div><div className="resource-number-value">{displayQuota(usage?.balanceQuota ?? null, account.quotaPerUnit, account.currency)}</div></div>
        <div><div className="resource-number-label">套餐剩余</div><div className="resource-number-value">{displayQuota(usage?.planRemainingQuota ?? null, account.quotaPerUnit, account.currency)}</div></div>
      </div>
    )}
    <div className="resource-footer"><span>{sourceLabel}{sampledAt ? ` · 截至 ${new Date(sampledAt).toLocaleString("zh-CN", { ...(isSub2Api ? { month: "numeric", day: "numeric" } : {}), hour: "2-digit", minute: "2-digit" })}` : " · 尚未同步"}</span>{account.adapter !== "manual" && <button className="icon-button" onClick={() => onRefresh(account)} title="请求刷新"><RefreshCw size={14} /></button>}</div>
    {!isPlanWindow && usage?.planResetAt && <div className="resource-footer"><span>套餐重置</span><span>{new Date(usage.planResetAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span></div>}
    {status === "error" && <div className="notice" style={{ marginTop: 12 }}><TriangleAlert size={13} /> {isSub2Api && !sub2apiUsage?.snapshot ? "同步失败，尚无可用数据" : "上次同步失败，已保留上次成功数据"}</div>}
    {account.lastOkAt && <div className="resource-footer"><span><ShieldCheck size={12} /> 凭据最近验证</span><span>{new Date(account.lastOkAt).toLocaleDateString("zh-CN")}</span></div>}
  </div>;
}
