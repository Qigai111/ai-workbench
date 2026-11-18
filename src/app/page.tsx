"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, CalendarClock, CircleDollarSign, Plus } from "lucide-react";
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
  const pending = data.tasks.filter((task) => task.occurrenceStatus === "pending");
  const todayTasks = data.tasks.filter((task) => task.occurrenceDate <= data.today);
  const upcomingTasks = data.tasks.filter((task) => task.occurrenceDate > data.today);
  const dueSoon = data.subscriptions.filter((item) => { const days = daysUntil(item.renewDate, data.today); return days !== null && days <= 14 && days >= 0; });
  const synced = data.accounts.filter((account) => (account.sub2apiUsage ?? account.usage)?.status === "ok").length;
  const failedCount = data.accounts.filter((account) => (account.sub2apiUsage ?? account.usage)?.status === "error").length;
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
  return <ClientPage><div className="topbar"><div><div className="eyebrow">Personal command center</div><h1>今天，先处理重要的事。</h1><p className="topbar-copy">{dateText} · {synced}/{data.accounts.length || 0} 个 AI 账户已同步</p></div><div className="topbar-actions"><span className="status-chip"><span className="dot" />本地运行</span><Link className="button primary" href="/tasks"><Plus size={15} />添加任务</Link></div></div>
    {error && <div className="notice" style={{ marginBottom: 16 }}>{error}</div>}
    <div className="summary-grid"><div className="stat-card"><span className="stat-label">待办事项</span><strong className="stat-value">{pending.length}</strong><span className="stat-note">逾期 + 未来 7 天</span></div><div className="stat-card"><span className="stat-label">AI 账户</span><strong className="stat-value">{data.accounts.length}</strong><span className="stat-note">{synced} 个数据完整{failedCount ? ` · ${failedCount} 个失败` : ""}</span></div><div className="stat-card"><span className="stat-label">今日 AI 消耗</span><strong className="stat-value" style={{ fontSize: 17 }}>{dailySpend.totals.length ? dailySpend.totals.map(([currency, amount]) => `${currency} ${amount.toFixed(2)}`).join(" · ") : "暂无可换算数据"}</strong><span className="stat-note">{dailySpend.unknownUnitCount ? `${dailySpend.unknownUnitCount} 个单位未换算` : "分币种汇总"}{dailySpend.estimatedCount ? ` · ${dailySpend.estimatedCount} 项估算` : ""}{dailySpend.manualCount ? ` · ${dailySpend.manualCount} 项手动` : ""}{dailySpend.staleCount ? ` · ${dailySpend.staleCount} 项陈旧` : ""}</span></div><div className="stat-card"><span className="stat-label">即将续费</span><strong className="stat-value">{dueSoon.length}</strong><span className="stat-note">未来 14 天</span></div></div>
    <div className="content-grid"><div className="section-stack"><section className="panel"><div className="panel-header"><div><h2>今日安排</h2><p>逾期、今天截止和今天的固定任务</p></div><Link className="button small ghost" href="/tasks">查看全部 <ArrowUpRight size={14} /></Link></div><TaskList tasks={todayTasks} today={data.today} onStatus={finish} /></section>{upcomingTasks.length > 0 && <section className="panel"><div className="panel-header"><div><h2>未来 7 天</h2><p>即将到来的截止日和固定任务</p></div></div><TaskList tasks={upcomingTasks} today={data.today} onStatus={finish} /></section>}<section className="panel"><div className="panel-header"><div><h2>续费提醒</h2><p>接下来 14 天内需要关注的订阅</p></div><Link className="button small ghost" href="/ai">管理订阅</Link></div>{dueSoon.length ? <div className="panel-body">{dueSoon.map((item) => <div className="task-row" key={item.id}><div className="task-main"><div className="task-title">{item.name}</div><div className="task-meta"><span className="tag warn"><CalendarClock size={11} /> {item.renewDate}</span><span>{item.currency} {(item.priceMinor / 100).toFixed(2)} · {daysUntil(item.renewDate, data.today)} 天后</span></div></div></div>)}</div> : <div className="empty">未来 14 天没有订阅续费。</div>}</section></div><section className="panel"><div className="panel-header"><div><h2>AI 资源</h2><p>今日消耗、余额和套餐状态</p></div><Link className="button small ghost" href="/ai">管理账户 <ArrowUpRight size={14} /></Link></div>{data.accounts.length ? data.accounts.map((account) => <ResourceCard key={account.id} account={account} onRefresh={refreshAccount} />) : <div className="empty"><CircleDollarSign size={22} style={{ marginBottom: 10 }} /><br />还没有添加 AI 账户。</div>}</section></div>
    {message && <button className="toast" onClick={() => setMessage("")}>{message}</button>}
  </ClientPage>;
}
