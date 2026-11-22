"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { apiRequest, useApi } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import { billingMoney, minorToCost, parseMinor } from "@/lib/finance";
import { shiftUsageDate } from "@/lib/usage-analytics";
import type { Account, Subscription } from "@/lib/types";

interface Summary {
  subscriptions: Subscription[];
  today: string;
  costs: { currency: string; amount: number | null }[];
  incomplete: boolean;
}

export default function SubscriptionsPage() {
  const query = useApi<Summary>("/api/subscriptions?summary=1", { subscriptions: [], today: "", costs: [], incomplete: false });
  const accounts = useApi<{ accounts: Account[] }>("/api/accounts", { accounts: [] });
  const [editor, setEditor] = useState<Subscription | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const editing = editor === "new" ? null : editor;
  const { subscriptions, today, costs, incomplete } = query.data;
  const active = subscriptions.filter((item) => !item.archivedAt);
  const list = showArchived ? subscriptions.filter((item) => item.archivedAt) : active;
  const due = today ? active.filter((item) => item.renewDate && item.renewDate >= today && item.renewDate <= shiftUsageDate(today, 14)) : [];

  async function write(method: string, id?: number, body?: object) {
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/api/subscriptions${id === undefined ? "" : `/${id}`}`, { method, body: body ? JSON.stringify(body) : undefined });
      setEditor(null);
      await query.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存失败"); }
    finally { setSaving(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const amount = value("price");
    try {
      void write(editing ? "PATCH" : "POST", editing?.id, {
        name: value("name"), priceMinor: amount === "" ? null : parseMinor(amount), currency: value("currency"), billingCycle: value("cycle"),
        renewDate: value("renew") || null, autoRenew: form.has("autoRenew"), manualUsed: value("usage"), notes: value("notes"),
        accountId: form.has("account") ? Number(value("account")) || null : undefined,
        includedAccountId: form.has("included") ? Number(value("included")) || null : undefined,
      });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "请检查金额"); }
  }

  function open(next: Subscription | "new") { setError(""); setEditor(next); }

  return <>
    <div className="topbar"><div><h1>AI 订阅</h1><p className="topbar-copy">汇总套餐费用、续费与额度。</p></div><div className="topbar-actions"><Link className="button" href="/finance">月账单</Link><button className="button primary" onClick={() => open("new")}>添加订阅</button></div></div>
    {(query.error || (!editor && error)) && <p className="notice page-error" role="alert">{query.error || error}</p>}
    <div className="page-grid">
      <section className="panel"><div className="panel-header"><div><h2>本月已记录套餐分摊</h2><p>{today ? `截至 ${today} · 北京时间` : "正在读取订阅…"}</p></div></div>
        <div className="panel-body finance-toolbar">{costs.length ? costs.map(({ currency, amount }) => <strong className="tag" key={currency}>{billingMoney(amount, currency)}</strong>) : <span className="secondary">{query.loading ? "读取中…" : "暂无已知金额"}</span>}{incomplete && <span className="secondary">部分订阅缺少费用或账期</span>}</div>
      </section>
      <section className="panel"><div className="panel-header"><div><h2>未来 14 天续费或到期</h2><p>按登记日期显示，实付可在月账单登记。</p></div></div>
        {due.length ? <div className="panel-body">{due.map((item) => <div className="renewal-row" key={item.id}><strong>{item.name}</strong><span>{item.renewDate} · {item.autoRenew ? "自动续费" : "到期"}</span></div>)}</div> : <p className="empty">{query.loading ? "读取中…" : "暂无已登记的近期续费或到期"}</p>}
      </section>
      <section className="panel"><div className="panel-header"><h2>订阅明细</h2><label className="check-label"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />查看归档</label></div>
        {list.length ? <div className="table-wrap"><table><thead><tr><th>服务</th><th>费用 / 周期</th><th>续费或到期</th><th>额度记录</th><th>操作</th></tr></thead><tbody>
          {list.map((item) => {
            const account = accounts.data.accounts.find((entry) => entry.id === item.accountId);
            return <tr key={item.id}><td><strong>{item.name}</strong>{item.notes && <div className="secondary wrapping">{item.notes}</div>}</td>
              <td>{item.priceMinor === null || !item.currency ? "未知" : billingMoney(minorToCost(item.priceMinor), item.currency)} / {item.billingCycle === "monthly" ? "月" : item.billingCycle === "yearly" ? "年" : "自定义或未知"}</td>
              <td>{item.renewDate || "未知"}<div className="secondary">{item.autoRenew ? "自动续费" : "到期停止"}</div></td>
              <td>{item.manualUsed || "未知"}{account && <div><Link className="text-link" href={`/ai#account-${account.id}`}>查看 {account.name} 额度</Link></div>}</td>
              <td>{item.archivedAt ? "已归档" : <div className="finance-toolbar"><button className="button small" onClick={() => open(item)}>编辑</button><button className="button small danger" disabled={saving} onClick={() => { if (window.confirm(`归档“${item.name}”？历史账单会保留。`)) void write("DELETE", item.id); }}>归档</button></div>}</td>
            </tr>;
          })}
        </tbody></table></div> : <p className="empty">{query.loading ? "正在读取订阅…" : showArchived ? "暂无归档订阅" : "暂无订阅"}</p>}
      </section>
    </div>
    {editor && <Modal title={editing ? "编辑订阅" : "添加订阅"} onClose={() => { if (!saving) setEditor(null); }}><form className="form" onSubmit={submit}>
      <label className="field">服务名称<input name="name" maxLength={100} required defaultValue={editing?.name} /></label>
      <div className="form-row"><label className="field">价格<input name="price" type="number" min="0" step="0.01" placeholder="留空表示未知" defaultValue={editing?.priceMinor == null ? "" : editing.priceMinor / 100} /></label><label className="field">币种<input name="currency" pattern="[A-Za-z]{3}" maxLength={3} placeholder="例如 CNY" defaultValue={editing?.currency} /></label></div>
      <div className="form-row"><div className="field"><label htmlFor="subscription-cycle">账期</label><select id="subscription-cycle" name="cycle" defaultValue={editing?.billingCycle ?? "custom"}><option value="custom">自定义或未知</option><option value="monthly">每月</option><option value="yearly">每年</option></select></div><label className="field">续费或到期日<input name="renew" type="date" defaultValue={editing?.renewDate ?? ""} /></label></div>
      <label className="check-label"><input name="autoRenew" type="checkbox" defaultChecked={editing?.autoRenew ?? true} />自动续费</label>
      <div className="field"><label htmlFor="subscription-account">关联额度账户</label><select id="subscription-account" name="account" defaultValue={editing?.accountId ?? ""} disabled={!accounts.data.accounts.length}><option value="">不关联</option>{editing?.accountId && !accounts.data.accounts.some((account) => account.id === editing.accountId) && <option value={editing.accountId}>原关联账户</option>}{accounts.data.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></div>
      <div className="field"><label htmlFor="subscription-included">套餐已包含的 API 账户</label><select id="subscription-included" name="included" aria-describedby="subscription-included-hint" defaultValue={editing?.includedAccountId ?? ""} disabled={!accounts.data.accounts.length}><option value="">无</option>{editing?.includedAccountId && !accounts.data.accounts.some((account) => account.id === editing.includedAccountId) && <option value={editing.includedAccountId}>原关联账户</option>}{accounts.data.accounts.filter((account) => account.adapter === "sub2api").map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select><span className="secondary" id="subscription-included-hint">仅在此账户全部扣费已包含在套餐中时选择；月账单在对应日期只计套餐费用。</span></div>
      <label className="field">手动用量<input name="usage" maxLength={200} defaultValue={editing?.manualUsed} /></label>
      <label className="field">备注<textarea name="notes" maxLength={2000} defaultValue={editing?.notes} /></label>
      {editing && <p className="secondary">费用和续费规则从保存当天生效，之前的记录保留。</p>}
      {error && <p className="notice page-error" role="alert">{error}</p>}
      <div className="form-actions"><button className="button primary" disabled={saving}>保存订阅</button></div>
    </form></Modal>}
  </>;
}
