"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ClientPage, useApi } from "@/components/ClientPage";
import { ResourceCard } from "@/components/ResourceCard";
import { CodexQuota, formatQuotaTime } from "@/components/CodexQuota";
import type { QuotaReport } from "@/lib/codex-connector";
import type { HomeSharedQuotaSummary } from "@/lib/shared-quota";
import { FinanceSummary } from "@/components/FinanceSummary";
import { billingMoney, minorToCost, type MonthBill } from "@/lib/finance";
import { useAccountRefresh } from "@/components/useAccountRefresh";
import { UsageOverview } from "@/components/UsageOverview";
import type { UsageOverview as UsageSummary } from "@/lib/usage-overview";
import type { Account, Subscription } from "@/lib/types";

interface Overview { today: string; timezone: string; accounts: Account[]; subscriptions: Subscription[]; bill: MonthBill | null; usage: UsageSummary | null; personalCodex: { report: QuotaReport | null } | null; sharedQuotas?: HomeSharedQuotaSummary[]; }

function daysUntil(date: string | null, today: string): number | null {
  if (!date) return null;
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export default function HomePage() {
  const { data, error, refresh } = useApi<Overview>("/api/overview", { today: "", timezone: "Asia/Shanghai", accounts: [], subscriptions: [], bill: null, usage: null, personalCodex: null, sharedQuotas: [] });
  const [message, setMessage] = useState("");
  const { refreshAccount, refreshing } = useAccountRefresh(refresh, setMessage);
  const dueSoon = data.subscriptions.filter((item) => { const days = daysUntil(item.renewDate, data.bill?.today ?? data.today); return days !== null && days <= 14 && days >= 0; });
  const dateText = useMemo(() => data.today ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "full", timeZone: data.timezone }).format(new Date(`${data.today}T12:00:00Z`)) : "正在读取日期", [data.today, data.timezone]);
  const billing = data.bill && <FinanceSummary bill={data.bill} home>
    {dueSoon.length > 0 && <div className="upcoming-renewals">
      <div className="section-heading"><h3>14 天内续费或到期</h3><Link className="text-link" href="/finance#subscriptions">管理订阅 <ArrowUpRight size={14} /></Link></div>
      {dueSoon.map((item) => <div className="renewal-row" key={item.id}><span>{item.name}</span><span className="secondary-text">{item.renewDate} · {item.priceMinor === null || !item.currency ? "价格未知" : billingMoney(minorToCost(item.priceMinor), item.currency)}</span></div>)}
    </div>}
  </FinanceSummary>;
  const resources = <section aria-label="当前余额与额度">
    <div className="section-heading"><h2>当前余额与额度</h2><Link className="text-link" href="/ai">管理账户 <ArrowUpRight size={14} /></Link></div>
    <div className="resource-grid">
      {data.personalCodex && <article className="resource-card" aria-label="个人 Codex 额度">
        <div className="section-heading"><h3>个人 Codex 额度</h3><Link className="text-link" href="/ai/codex-connector">{data.personalCodex.report ? "同步设置" : "配置 Windows 同步"} <ArrowUpRight size={14} /></Link></div>
        {data.personalCodex.report ? <CodexQuota report={data.personalCodex.report} now={new Date().getTime()} /> : <p className="resource-sub">等待电脑首次上传额度</p>}
      </article>}
      {(data.sharedQuotas ?? []).map((pool) => <article className="resource-card" key={`shared-${pool.poolId}`} aria-label={`共享额度 ${pool.poolName}`}>
        <div className="section-heading"><h3>{pool.poolName}</h3><Link className="text-link" href="/team/quota">分摊详情 <ArrowUpRight size={14} /></Link></div>
        {pool.active5h || pool.activeWeekly ? <>
          <p className="resource-sub">{pool.sampledAt ? `总池采样 ${formatQuotaTime(pool.sampledAt)}（北京时间）` : "等待总池快照"}</p>
          <dl className="resource-metrics">
            {pool.active5h && <div><dt>5 小时剩余</dt><dd>{pool.active5h.remainingPercent.toFixed(0)}%
              <div className="resource-sub">你约占 {pool.active5h.myAttributedQuotaPercent !== null ? `${pool.active5h.myAttributedQuotaPercent.toFixed(1)}%` : "未知"}{!pool.active5h.isComplete ? " · 待校准" : ""}</div>
            </dd></div>}
            {pool.activeWeekly && <div><dt>周额度剩余</dt><dd>{pool.activeWeekly.remainingPercent.toFixed(0)}%
              <div className="resource-sub">你约占 {pool.activeWeekly.myAttributedQuotaPercent !== null ? `${pool.activeWeekly.myAttributedQuotaPercent.toFixed(1)}%` : "未知"}{!pool.activeWeekly.isComplete ? " · 待校准" : ""}</div>
            </dd></div>}
          </dl>
        </> : <p className="resource-sub">已加入共享池，等待客户端上报总池额度与用量</p>}
      </article>)}
      {data.accounts.map((account) => <ResourceCard key={account.id} account={account} balanceOnly onRefresh={refreshAccount} refreshing={refreshing.has(account.id)} />)}
      {!data.personalCodex && !(data.sharedQuotas?.length) && !data.accounts.length && <p className="empty">暂无账户</p>}
    </div>
  </section>;
  return <ClientPage>
    <div className="topbar"><div><h1>AI 工作台</h1><p className="topbar-copy">{dateText}</p></div><Link className="text-link" href="/ai/usage">查看用量明细 <ArrowUpRight size={14} /></Link></div>
    {error && <div className="notice page-error" role="alert">{error}</div>}
    {data.usage ? <UsageOverview usage={data.usage} billing={billing} resources={resources} /> : !error && <div className="empty" role="status">正在读取总览…</div>}
    {message && <button className="toast" onClick={() => setMessage("")}>{message}</button>}
  </ClientPage>;
}
