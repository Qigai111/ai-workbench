import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatQuotaTime } from "@/components/CodexQuota";
import { WeeklyQuotaReset } from "@/components/WeeklyQuotaReset";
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
  isSolo,
  weeklyResetNow,
}: {
  label: string;
  window: NonNullable<HomeSharedQuotaSummary["active5h"]>;
  cnyRate: number;
  isSolo: boolean;
  weeklyResetNow?: number;
}) {
  const tone = window.remainingPercent <= 15 ? " critical" : window.remainingPercent <= 35 ? " warning" : "";
  const costPair = `${fmtUsd(window.myCostUsd)} (${fmtCny(window.myCostUsd, cnyRate)})`;
  const footText = isSolo
    ? window.myCostUsd > 0
      ? `本轮等效消耗 ${costPair}`
      : `本轮已用 ${window.usedPercent.toFixed(1)}%`
    : `${window.myAttributedQuotaPercent !== null ? `你约占 ${window.myAttributedQuotaPercent.toFixed(1)}%` : "你约占 未知"}${window.myCostUsd > 0 ? ` · ${costPair}` : ""}`;
  return (
    <div className="plan-row">
      <div className="plan-row-head">
        <span className="plan-label">{label}</span>
        <strong className={`plan-percent${tone}`}>剩 {window.remainingPercent.toFixed(0)}%</strong>
      </div>
      <div className="plan-bar" aria-hidden="true">
        <div className={`plan-bar-fill${tone}`} style={{ width: `${Math.min(100, Math.max(0, window.remainingPercent))}%` }} />
      </div>
      <div className="plan-row-foot">{footText}</div>
      {weeklyResetNow === undefined ? <time className="plan-row-foot" dateTime={window.resetAt}>{formatResetShort(window.resetAt)}</time>
        : <WeeklyQuotaReset resetAt={window.resetAt} remaining={window.remainingPercent} sampledAt={window.sampledAt ?? null} now={weeklyResetNow} />}
    </div>
  );
}

export function SharedQuotaCard({ pool, weeklyResetNow }: { pool: HomeSharedQuotaSummary; weeklyResetNow?: number }) {
  const isSolo = pool.memberCount <= 1;
  const incomplete = !isSolo && Boolean((pool.active5h && !pool.active5h.isComplete) || (pool.activeWeekly && !pool.activeWeekly.isComplete));
  return (
    <article className="resource-card" aria-label={`${isSolo ? "个人 Gemini 额度" : "共享额度"} ${pool.poolName}`} data-ag-spotlight="">
      <div className="resource-top">
        <div>
          <h3 className="resource-name">{pool.poolName}</h3>
          <div className="resource-sub">
            {isSolo ? "Antigravity 个人独享" : "Antigravity 共享套餐"} · {modelPoolLabels[pool.modelPool]}
          </div>
        </div>
        <Link className="text-link" href="/ai/quota">{isSolo ? "用量详情" : "分摊详情"} <ArrowUpRight size={14} /></Link>
      </div>
      {pool.active5h || pool.activeWeekly ? (
        <div className="resource-windows">
          {pool.active5h && <QuotaWindowBar label="5 小时额度" window={pool.active5h} cnyRate={pool.cnyRate} isSolo={isSolo} />}
          {pool.activeWeekly && <QuotaWindowBar label="周额度" window={pool.activeWeekly} cnyRate={pool.cnyRate} isSolo={isSolo} weeklyResetNow={weeklyResetNow} />}
        </div>
      ) : (
        <p className="resource-sub">
          {isSolo ? "个人额度池已创建，等待本机同步客户端上报额度与用量" : "已加入共享池，等待客户端上报总池额度与用量"}
        </p>
      )}
      <div className="resource-footer">
        <span className="resource-status">
          {pool.sampledAt ? `采样于 ${formatQuotaTime(pool.sampledAt)}` : "等待额度快照"}
        </span>
        {incomplete && <span className="resource-status stale">含未同步成员 · 待校准</span>}
      </div>
    </article>
  );
}
