import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatQuotaTime } from "@/components/CodexQuota";
import { modelPoolLabels, type HomeSharedQuotaSummary } from "@/lib/shared-quota";

function fmtUsd(value: number) {
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

function fmtCny(usd: number, rate: number) {
  const cny = usd * rate;
  return cny >= 100 ? `¥${cny.toFixed(0)}` : `¥${cny.toFixed(1)}`;
}

function formatResetShort(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "重置未知";
  return `重置 ${date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}`;
}

function QuotaWindowBar({
  label,
  window,
  cnyRate,
}: {
  label: string;
  window: NonNullable<HomeSharedQuotaSummary["active5h"]>;
  cnyRate: number;
}) {
  const tone = window.remainingPercent <= 15 ? " critical" : window.remainingPercent <= 35 ? " warning" : "";
  const shareText = window.myAttributedQuotaPercent !== null
    ? `你约占 ${window.myAttributedQuotaPercent.toFixed(1)}%`
    : "你约占 未知";
  const costText = window.myCostUsd > 0 ? ` · ${fmtUsd(window.myCostUsd)} (${fmtCny(window.myCostUsd, cnyRate)})` : "";
  return (
    <div className="plan-row">
      <div className="plan-row-head">
        <span className="plan-label">{label}</span>
        <strong className={`plan-percent${tone}`}>剩 {window.remainingPercent.toFixed(0)}%</strong>
      </div>
      <div className="plan-bar" aria-hidden="true">
        <div className={`plan-bar-fill${tone}`} style={{ width: `${Math.min(100, Math.max(0, window.remainingPercent))}%` }} />
      </div>
      <div className="plan-row-foot">{shareText}{costText}</div>
      <time className="plan-row-foot" dateTime={window.resetAt}>{formatResetShort(window.resetAt)}</time>
    </div>
  );
}

export function SharedQuotaCard({ pool }: { pool: HomeSharedQuotaSummary }) {
  const incomplete = Boolean((pool.active5h && !pool.active5h.isComplete) || (pool.activeWeekly && !pool.activeWeekly.isComplete));
  return (
    <article className="resource-card" aria-label={`共享额度 ${pool.poolName}`}>
      <div className="resource-top">
        <div>
          <h3 className="resource-name">{pool.poolName}</h3>
          <div className="resource-sub">Antigravity 共享套餐 · {modelPoolLabels[pool.modelPool]}</div>
        </div>
        <Link className="text-link" href="/ai/quota">分摊详情 <ArrowUpRight size={14} /></Link>
      </div>
      {pool.active5h || pool.activeWeekly ? (
        <div className="resource-windows">
          {pool.active5h && <QuotaWindowBar label="5 小时额度" window={pool.active5h} cnyRate={pool.cnyRate} />}
          {pool.activeWeekly && <QuotaWindowBar label="周额度" window={pool.activeWeekly} cnyRate={pool.cnyRate} />}
        </div>
      ) : (
        <p className="resource-sub">已加入共享池，等待客户端上报总池额度与用量</p>
      )}
      <div className="resource-footer">
        <span className="resource-status">
          {pool.sampledAt ? `采样于 ${formatQuotaTime(pool.sampledAt)}` : "等待总池快照"}
        </span>
        {incomplete && <span className="resource-status stale">含未同步成员 · 待校准</span>}
      </div>
    </article>
  );
}
