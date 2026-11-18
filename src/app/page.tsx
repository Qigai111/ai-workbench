"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { ClientPage, apiRequest, useApi } from "@/components/ClientPage";
import { ResourceCard } from "@/components/ResourceCard";
import { TaskList } from "@/components/TaskList";
import type { Account, Subscription, TaskItem } from "@/lib/types";

interface Overview { today: string; timezone: string; accounts: Account[]; subscriptions: Subscription[]; tasks: TaskItem[]; }

function daysUntil(date: string | null, today: string): number | null {
  if (!date) return null;
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export default function HomePage() {
  const { data, error, refresh } = useApi<Overview>("/api/overview", { today: "", timezone: "Asia/Shanghai", accounts: [], subscriptions: [], tasks: [] });
  const [message, setMessage] = useState("");
  const todayTasks = data.tasks.filter((task) => task.occurrenceDate <= data.today);
  const upcomingTasks = data.tasks.filter((task) => task.occurrenceDate > data.today);
  const dueSoon = data.subscriptions.filter((item) => { const days = daysUntil(item.renewDate, data.today); return days !== null && days <= 14 && days >= 0; });
  const dailySpend = useMemo(() => {
    const totals = new Map<string, number>();
    let unknownUnitCount = 0;
    let estimatedCount = 0;
    let manualCount = 0;
    let staleCount = 0;
    for (const account of data.accounts) {
      const amount = account.usage?.consumedQuota;
      if (amount === null || amount === undefined) continue;
      if (account.usage?.source === "estimate") estimatedCount += 1;
      if (account.usage?.source === "manual") manualCount += 1;
      if (account.usage?.status === "stale" || account.usage?.status === "error") staleCount += 1;
      if (!account.quotaPerUnit || account.quotaPerUnit <= 0) {
        unknownUnitCount += 1;
        continue;
      }
      totals.set(account.currency, (totals.get(account.currency) || 0) + amount / account.quotaPerUnit);
    }
    return { totals: [...totals.entries()], unknownUnitCount, estimatedCount, manualCount, staleCount };
  }, [data.accounts]);
  const finish = async (task: TaskItem, status: "done" | "skipped" | "pending") => {
    try { await apiRequest(`/api/tasks/${task.id}/occurrence`, { method: "POST", body: JSON.stringify({ date: task.occurrenceDate, status }) }); await refresh(); } catch (reason) { setMessage(reason instanceof Error ? reason.message : "更新失败"); }
  };
  const refreshAccount = async (account: Account) => {
    try { const result = await apiRequest<{ requestId: number }>(`/api/accounts/${account.id}/refresh`, { method: "POST" }); setMessage("已加入同步队列"); const started = Date.now(); const timer = window.setInterval(async () => { const body = await apiRequest<{ request: { status: string; result_message?: string } }>(`/api/sync-requests/${result.requestId}`); if (body.request.status !== "queued" && body.request.status !== "running" || Date.now() - started > 30_000) { window.clearInterval(timer); setMessage(body.request.result_message || "同步请求已完成"); await refresh(); } }, 1_000); } catch (reason) { setMessage(reason instanceof Error ? reason.message : "刷新失败"); }
  };
  const dateText = useMemo(() => data.today ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "full", timeZone: data.timezone }).format(new Date(`${data.today}T12:00:00Z`)) : "正在读取日期", [data.today, data.timezone]);
  const spendNotes = [
    dailySpend.unknownUnitCount && `${dailySpend.unknownUnitCount} 项未换算`,
    dailySpend.estimatedCount && `${dailySpend.estimatedCount} 项估算`,
    dailySpend.manualCount && `${dailySpend.manualCount} 项手动`,
    dailySpend.staleCount && `${dailySpend.staleCount} 项未更新`,
  ].filter(Boolean);

  return <ClientPage>
    <div className="topbar"><div><h1>今日工作台</h1><p className="topbar-copy">{dateText}</p></div><div className="topbar-actions"><Link className="button primary" href="/tasks"><Plus size={15} />添加任务</Link></div></div>
    {error && <div className="notice page-error" role="alert">{error}</div>}
    <div className="content-grid">
      <section className="section-stack">
        <div className="section-heading"><h2>AI 资源</h2><Link className="text-link" href="/ai">管理账户 <ArrowUpRight size={14} /></Link></div>
        {data.accounts.length ? <div className="resource-grid overview-resources">{data.accounts.map((account) => <ResourceCard key={account.id} account={account} onRefresh={refreshAccount} />)}</div> : <div className="empty empty-line">{data.today ? "暂无 AI 账户" : "正在读取账户…"}</div>}
        {(dailySpend.totals.length > 0 || spendNotes.length > 0) && <div className="spend-line secondary-text">
          今日消耗（可换算）<strong>{dailySpend.totals.map(([currency, amount]) => `${currency} ${amount.toFixed(2)}`).join(" · ") || "未知"}</strong>
          {spendNotes.length > 0 && <span>{spendNotes.join(" · ")}</span>}
        </div>}
      </section>
      <div className="section-stack">
        <section>
          <div className="section-heading"><h2>今日安排</h2><Link className="text-link" href="/tasks">查看全部 <ArrowUpRight size={14} /></Link></div>
          <TaskList tasks={todayTasks} today={data.today} onStatus={finish} />
        </section>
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
