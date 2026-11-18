"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { ClientPage, apiRequest, useApi } from "@/components/ClientPage";
import { ResourceCard } from "@/components/ResourceCard";
import { TaskList } from "@/components/TaskList";
import { useAccountRefresh } from "@/components/useAccountRefresh";
import { UsageOverview } from "@/components/UsageOverview";
import type { UsageOverview as UsageSummary } from "@/lib/usage-overview";
import type { Account, Subscription, TaskItem } from "@/lib/types";

interface Overview { today: string; timezone: string; accounts: Account[]; subscriptions: Subscription[]; tasks: TaskItem[]; usage: UsageSummary | null; }

function daysUntil(date: string | null, today: string): number | null {
  if (!date) return null;
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export default function HomePage() {
  const { data, error, refresh } = useApi<Overview>("/api/overview", { today: "", timezone: "Asia/Shanghai", accounts: [], subscriptions: [], tasks: [], usage: null });
  const [message, setMessage] = useState("");
  const { refreshAccount, refreshing } = useAccountRefresh(refresh, setMessage);
  const todayTasks = data.tasks.filter((task) => task.occurrenceDate <= data.today);
  const upcomingTasks = data.tasks.filter((task) => task.occurrenceDate > data.today);
  const dueSoon = data.subscriptions.filter((item) => { const days = daysUntil(item.renewDate, data.today); return days !== null && days <= 14 && days >= 0; });
  const finish = async (task: TaskItem, status: "done" | "skipped" | "pending") => {
    try { await apiRequest(`/api/tasks/${task.id}/occurrence`, { method: "POST", body: JSON.stringify({ date: task.occurrenceDate, status }) }); await refresh(); } catch (reason) { setMessage(reason instanceof Error ? reason.message : "更新失败"); }
  };
  const dateText = useMemo(() => data.today ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "full", timeZone: data.timezone }).format(new Date(`${data.today}T12:00:00Z`)) : "正在读取日期", [data.today, data.timezone]);
  return <ClientPage>
    <div className="topbar"><div><h1>AI 用量总览</h1><p className="topbar-copy">{dateText}{data.usage?.accountCount ? " · Sub2API 实扣 · 北京时间" : ""}</p></div><div className="topbar-actions"><Link className="button" href="/ai/usage">用量明细 <ArrowUpRight size={15} /></Link></div></div>
    {error && <div className="notice page-error" role="alert">{error}</div>}
    {data.usage ? <UsageOverview usage={data.usage} /> : !error && <div className="empty" role="status">正在读取用量…</div>}
    <div className="page-grid overview-sections">
      <section className="section-stack">
        <div className="section-heading"><h2>余额与套餐额度</h2><Link className="text-link" href="/ai">管理账户 <ArrowUpRight size={14} /></Link></div>
        {data.accounts.length ? <div className="resource-grid">{data.accounts.map((account) => <ResourceCard key={account.id} account={account} onRefresh={refreshAccount} refreshing={refreshing.has(account.id)} />)}</div> : <div className="empty empty-line">{data.today ? "暂无 AI 账户" : "正在读取账户…"}</div>}
      </section>
      <div className="section-stack">
        {todayTasks.length > 0 && <section>
          <div className="section-heading"><h2>今日安排</h2><Link className="text-link" href="/tasks">管理任务 <Plus size={14} /></Link></div>
          <TaskList tasks={todayTasks} today={data.today} onStatus={finish} />
        </section>}
        {upcomingTasks.length > 0 && <details className="overview-details">
          <summary>未来 7 天 <span className="disclosure-end">{upcomingTasks.filter((task) => task.occurrenceStatus === "pending").length} 项待办 <ChevronDown size={14} aria-hidden="true" /></span></summary>
          <TaskList tasks={upcomingTasks} today={data.today} onStatus={finish} />
        </details>}
        {dueSoon.length > 0 && <section className="renewals">
          <div className="section-heading"><h2>即将续费</h2><Link className="text-link" href="/ai">管理订阅 <ArrowUpRight size={14} /></Link></div>
          {dueSoon.map((item) => <div className="renewal-row" key={item.id}><span>{item.name}</span><span className="secondary-text">{item.renewDate} · {item.currency} {(item.priceMinor / 100).toFixed(2)}</span></div>)}
        </section>}
      </div>
    </div>
    {message && <button className="toast" onClick={() => setMessage("")}>{message}</button>}
  </ClientPage>;
}
