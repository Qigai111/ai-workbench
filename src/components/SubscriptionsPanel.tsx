"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { apiRequest } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import { billingMoney, minorToCost, parseMinor, type SubscriptionCatalog } from "@/lib/finance";
import { shiftUsageDate } from "@/lib/usage-analytics";
import type { Subscription } from "@/lib/types";

export function SubscriptionsPanel({ catalog, today, loading, onChange, onRecordPayment, canRecord }: {
  catalog?: SubscriptionCatalog; today?: string; loading: boolean;
  onChange: () => Promise<void>;
  onRecordPayment: (subscription: Subscription) => void;
  canRecord: boolean;
}) {
  const [editor, setEditor] = useState<Subscription | "new" | null>(null);
  const [scope, setScope] = useState("active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const editing = editor === "new" ? null : editor;
  const { subscriptions = [], accounts = [] } = catalog ?? {};
  const sub2apiAccounts = accounts.filter((account) => account.adapter === "sub2api");
  const active = subscriptions.filter((item) => !item.archivedAt);
  const dueBefore = today && shiftUsageDate(today, 14);
  const isDue = (item: Subscription) => Boolean(today && dueBefore && !item.archivedAt && item.renewDate && item.renewDate >= today && item.renewDate <= dueBefore);
  const list = scope === "archived" ? subscriptions.filter((item) => item.archivedAt) : scope === "due" ? active.filter(isDue) : active;

  async function write(method: string, id?: number, body?: object) {
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/api/subscriptions${id === undefined ? "" : `/${id}`}`, { method, body: body ? JSON.stringify(body) : undefined });
      setEditor(null);
      if (method === "POST") setScope("active");
      await onChange();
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

  return <section id="subscriptions" className="panel ledger-panel" aria-labelledby="subscriptions-heading">
    <div className="panel-header"><div><h2 id="subscriptions-heading">订阅管理</h2>{today && <p>截至 {today}</p>}</div><button className="button small" disabled={!catalog || saving} onClick={() => open("new")}>添加订阅</button></div>
    {!editor && error && <p className="notice page-error" role="alert">{error}</p>}
    <div className="ledger-controls" role="group" aria-label="订阅范围">{[["active", "使用中"], ["due", "14 天内续费或到期"], ["archived", "已归档"]].map(([key, label]) =>
      <button type="button" key={key} aria-pressed={scope === key} onClick={() => setScope(key)}>{label}</button>)}</div>
    {list.map((item) => {
      const account = accounts.find((entry) => entry.id === item.accountId);
      return <article className="subscription-row" key={item.id} aria-label={item.name}>
        <div className="subscription-line"><h3>{item.name}</h3><strong>{item.priceMinor === null || !item.currency ? "未知" : billingMoney(minorToCost(item.priceMinor), item.currency)} / {item.billingCycle === "monthly" ? "月" : item.billingCycle === "yearly" ? "年" : "自定义或未知"}</strong></div>
        <div className="subscription-line"><span className={isDue(item) ? "renewal-soon" : "secondary-text"}>{item.autoRenew ? "自动续费" : "到期停止"} · {item.renewDate || "日期未知"}</span>
          {!item.archivedAt && <button className="button small" disabled={!canRecord} onClick={() => onRecordPayment(item)}>记付款</button>}</div>
        <details className="subscription-details"><summary>明细与管理</summary>
          <p>额度记录 · {item.manualUsed || "未知"}</p>{item.notes && <p>{item.notes}</p>}
          {account && <Link className="text-link" href={`/ai#account-${account.id}`}>查看 {account.name} 额度</Link>}
          {!item.archivedAt && <div className="detail-actions"><button className="button small" onClick={() => open(item)}>编辑订阅</button><button className="button small danger" disabled={saving} onClick={() => { if (window.confirm(`归档“${item.name}”？历史账单会保留。`)) void write("DELETE", item.id); }}>归档</button></div>}
        </details>
      </article>;
    })}
    {!list.length && <p className="empty">{!catalog ? (loading ? "正在读取订阅…" : "订阅列表暂不可用") : scope === "archived" ? "暂无归档订阅" : scope === "due" ? "未来 14 天暂无已登记的续费或到期" : "暂无订阅"}</p>}
    {editor && <Modal title={editing ? "编辑订阅" : "添加订阅"} onClose={() => { if (!saving) setEditor(null); }}><form className="form" onSubmit={submit}>
      <label className="field">服务名称<input name="name" maxLength={100} required defaultValue={editing?.name} /></label>
      <div className="form-row"><label className="field">价格<input name="price" type="number" min="0" step="0.01" placeholder="留空表示未知" defaultValue={editing?.priceMinor == null ? "" : editing.priceMinor / 100} /></label><label className="field">币种<input name="currency" pattern="[A-Za-z]{3}" maxLength={3} placeholder="例如 CNY" defaultValue={editing?.currency} /></label></div>
      <div className="form-row"><div className="field"><label htmlFor="subscription-cycle">账期</label><select id="subscription-cycle" name="cycle" defaultValue={editing?.billingCycle ?? "custom"}><option value="custom">自定义或未知</option><option value="monthly">每月</option><option value="yearly">每年</option></select></div><label className="field">续费或到期日<input name="renew" type="date" defaultValue={editing?.renewDate ?? ""} /></label></div>
      <label className="check-label"><input name="autoRenew" type="checkbox" defaultChecked={editing?.autoRenew ?? true} />自动续费</label>
      <div className="field"><label htmlFor="subscription-account">关联额度账户</label><select id="subscription-account" name="account" defaultValue={editing?.accountId ?? ""} disabled={!accounts.length && !editing?.accountId}><option value="">不关联</option>{editing?.accountId && !accounts.some((account) => account.id === editing.accountId) && <option value={editing.accountId}>原关联账户</option>}{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></div>
      <div className="field"><label htmlFor="subscription-included">套餐已包含的 API 账户</label><select id="subscription-included" name="included" aria-describedby="subscription-included-hint" defaultValue={editing?.includedAccountId ?? ""} disabled={!sub2apiAccounts.length && !editing?.includedAccountId}><option value="">无</option>{editing?.includedAccountId && !sub2apiAccounts.some((account) => account.id === editing.includedAccountId) && <option value={editing.includedAccountId}>原关联账户</option>}{sub2apiAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select><span className="secondary" id="subscription-included-hint">仅在此账户全部扣费已包含在套餐中时选择；月账单在对应日期只计套餐费用。</span></div>
      <label className="field">手动用量<input name="usage" maxLength={200} defaultValue={editing?.manualUsed} /></label>
      <label className="field">备注<textarea name="notes" maxLength={2000} defaultValue={editing?.notes} /></label>
      {editing && <p className="secondary">费用和续费规则从保存当天生效，之前的记录保留。</p>}
      {error && <p className="notice page-error" role="alert">{error}</p>}
      <div className="form-actions"><button className="button primary" disabled={saving}>保存订阅</button></div>
    </form></Modal>}
  </section>;
}
