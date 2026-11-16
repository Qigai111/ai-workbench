import { RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Account } from "@/lib/types";

function displayQuota(value: number | null, quotaPerUnit: number | null, currency: string): string {
  if (value === null) return "未知";
  if (quotaPerUnit && quotaPerUnit > 0) return `${currency} ${(value / quotaPerUnit).toFixed(2)}`;
  return `${value.toLocaleString()} units`;
}

export function ResourceCard({ account, onRefresh }: { account: Account; onRefresh: (account: Account) => void }) {
  const usage = account.usage;
  const status = usage?.status === "error" ? "error" : usage?.status === "stale" || usage?.status === "partial" ? "stale" : "";
  const statusLabel = status === "error" ? "同步失败" : status === "stale" ? "数据不完整" : usage?.source === "manual" ? "手动数据" : usage ? "已同步" : "等待同步";
  const sourceLabel = usage?.source === "stat" ? "API 统计" : usage?.source === "estimate" ? "估算值" : usage?.source === "manual" ? "手动录入" : usage?.source === "unknown" ? "暂无来源" : "";
  return <div className="resource-card">
    <div className="resource-top">
      <div><div className="resource-name">{account.name}</div><div className="resource-sub">{account.adapter.toUpperCase()} · {account.currency}</div></div>
      <div className={`resource-status ${status}`}><span className="dot" style={{ background: status === "error" ? "var(--red)" : status === "stale" ? "var(--amber)" : undefined }} />{statusLabel}</div>
    </div>
    <div className="resource-numbers">
      <div><div className="resource-number-label">今日消耗</div><div className="resource-number-value">{displayQuota(usage?.consumedQuota ?? null, account.quotaPerUnit, account.currency)}</div></div>
      <div><div className="resource-number-label">当前余额</div><div className="resource-number-value">{displayQuota(usage?.balanceQuota ?? null, account.quotaPerUnit, account.currency)}</div></div>
      <div><div className="resource-number-label">套餐剩余</div><div className="resource-number-value">{displayQuota(usage?.planRemainingQuota ?? null, account.quotaPerUnit, account.currency)}</div></div>
    </div>
    <div className="resource-footer"><span>{sourceLabel}{usage ? ` · 截至 ${new Date(usage.updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}` : " · 尚未同步"}</span>{account.adapter !== "manual" && <button className="icon-button" onClick={() => onRefresh(account)} title="请求刷新"><RefreshCw size={14} /></button>}</div>
    {usage?.planResetAt && <div className="resource-footer"><span>套餐重置</span><span>{new Date(usage.planResetAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span></div>}
    {status === "error" && <div className="notice" style={{ marginTop: 12 }}><TriangleAlert size={13} /> 上次同步失败，已保留上次成功数据</div>}
    {account.lastOkAt && <div className="resource-footer"><span><ShieldCheck size={12} /> 凭据最近验证</span><span>{new Date(account.lastOkAt).toLocaleDateString("zh-CN")}</span></div>}
  </div>;
}
