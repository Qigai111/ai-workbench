"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { apiRequest, useApi } from "@/components/ClientPage";
import { FinanceSummary } from "@/components/FinanceSummary";
import { Modal } from "@/components/Modal";
import { billingMoney, cashKinds, minorToCost, parseMinor, type CashEntry, type MonthBill } from "@/lib/finance";
import { stepUsagePeriod } from "@/lib/usage-analytics";

type Editor = { type: "budget"; currency: string; limit: number | null } | { type: "cash"; entry?: CashEntry };

export default function FinancePage() {
  const [month, setMonth] = useState("");
  const query = useApi<MonthBill | null>(`/api/finance${month ? `?month=${month}` : ""}`, null);
  const bill = query.data;
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = month || query.data?.month || "";
  const latest = query.lastData?.today.slice(0, 7);

  const openEditor = (next: Editor) => { setError(""); setEditor(next); };
  async function write(body: object, newMonth?: string) {
    setError("");
    setSaving(true);
    try {
      await apiRequest("/api/finance", { method: "POST", body: JSON.stringify(body) });
      setEditor(null);
      if (newMonth && newMonth !== selected) setMonth(newMonth);
      else await query.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存失败"); }
    finally { setSaving(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !editor || !bill) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    try {
      const amount = value("amount");
      const currency = value("currency").toUpperCase();
      if (editor.type === "budget") {
        void write({ action: "budget", month: bill.month, currency, limitMinor: amount ? parseMinor(amount) : null });
      } else {
        const paidOn = value("date");
        void write({ action: "cash", id: editor.entry?.id, paidOn, title: value("title"), kind: value("kind"), currency, amountMinor: parseMinor(amount) }, paidOn.slice(0, 7));
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "请检查金额"); }
  }

  return <>
    <div className="topbar"><div><h1>月账单与预算</h1><p className="topbar-copy">按月查看使用成本、付款记录和预算。</p></div><Link className="button" href="/subscriptions">管理订阅</Link></div>
    <div className="finance-toolbar">
      <button className="button small" disabled={!selected || selected <= "1000-01"} onClick={() => setMonth(stepUsagePeriod("month", `${selected}-01`, -1).slice(0, 7))}>上个月</button>
      <div className="field"><input aria-label="账单月份" type="month" value={selected} min="1000-01" max={latest} onChange={(event) => { if (event.target.validity.valid) setMonth(event.target.value); }} /></div>
      <button className="button small" disabled={!selected || selected === latest} onClick={() => setMonth(stepUsagePeriod("month", `${selected}-01`, 1).slice(0, 7))}>下个月</button>
      {latest && selected !== latest && <button className="button small" onClick={() => setMonth("")}>回到本月</button>}
    </div>
    {(query.error || (!editor && error)) && <p className="notice page-error" role="alert">{query.error || error}</p>}
    {!bill && !query.error && <p className="empty" role="status">正在读取账单…</p>}
    {bill && <div className="page-grid">
      <FinanceSummary bill={bill} />
      <section className="panel"><div className="panel-header"><div><h2>预算设置</h2><p>按币种设置当前所选月份的使用成本上限。</p></div><button className="button small" onClick={() => openEditor({ type: "budget", currency: "CNY", limit: null })}>设置预算</button></div>
        {bill.currencies.some((item) => item.budgetMinor !== null) && <div className="panel-body finance-toolbar">{bill.currencies.filter((item) => item.budgetMinor !== null).map((item) => <button className="button small" key={item.currency} onClick={() => openEditor({ type: "budget", currency: item.currency, limit: item.budgetMinor })}>编辑 {item.currency} 预算</button>)}</div>}
      </section>
      <section className="panel"><div className="panel-header"><div><h2>使用成本明细</h2><p>API 实扣合计与套餐自然月或自然年分摊。</p></div></div>
        {bill.rows.length ? <div className="table-wrap"><table><thead><tr><th>服务</th><th>类型</th><th>已记录金额</th><th>数据缺口</th></tr></thead><tbody>
          {bill.rows.map((row) => <tr key={row.key}><td>{row.title}</td><td>{row.kind === "api" ? "API 实扣" : "套餐分摊"}</td><td>{billingMoney(row.amount, row.currency ?? "")}</td><td>{row.gap ? <details><summary>{row.gap} · {row.dates.length} 天</summary><div className="finance-dates">{row.dates.join("、")}</div></details> : "—"}</td></tr>)}
        </tbody></table></div> : <p className="empty">这个月没有使用成本记录。</p>}
      </section>
      <section className="panel"><div className="panel-header"><div><h2>付款记录</h2><p>手动登记实际扣款、充值和退款。退款按负数汇总。</p></div><button className="button small" onClick={() => openEditor({ type: "cash" })}>记一笔付款</button></div>
        {bill.cash.length ? <div className="table-wrap"><table><thead><tr><th>日期</th><th>项目</th><th>类型</th><th>金额</th><th>操作</th></tr></thead><tbody>
          {bill.cash.map((entry) => <tr key={entry.id}><td>{entry.paidOn}</td><td>{entry.title}</td><td>{cashKinds[entry.kind]}</td><td>{billingMoney(minorToCost(entry.amountMinor) * (entry.kind === "refund" ? -1 : 1), entry.currency)}</td><td><div className="finance-toolbar"><button className="button small" onClick={() => openEditor({ type: "cash", entry })}>编辑</button><button className="button small danger" disabled={saving} onClick={() => { if (window.confirm(`删除“${entry.title}”的付款记录？`)) void write({ action: "removeCash", id: entry.id }); }}>删除</button></div></td></tr>)}
        </tbody></table></div> : <p className="empty">这个月尚未登记付款。</p>}
      </section>
    </div>}
    {editor && bill && <Modal title={editor.type === "budget" ? `${bill.month} 月预算` : editor.entry ? "编辑付款" : "记一笔付款"} onClose={() => { if (!saving) setEditor(null); }}>
      <form className="form" onSubmit={submit}>
        {editor.type === "cash" && <>
          <label className="field">项目<input name="title" required maxLength={100} defaultValue={editor.entry?.title} /></label>
          <div className="form-row"><label className="field">付款日<input name="date" type="date" required min="1000-01-01" max={bill.today} defaultValue={editor.entry?.paidOn ?? bill.end} /></label>
            <div className="field"><label htmlFor="payment-kind">类型</label><select id="payment-kind" name="kind" defaultValue={editor.entry?.kind}>{Object.entries(cashKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div></div>
        </>}
        <div className="form-row"><label className="field">币种<input name="currency" required pattern="[A-Za-z]{3}" maxLength={3} readOnly={editor.type === "budget" && editor.limit !== null} defaultValue={editor.type === "budget" ? editor.currency : editor.entry?.currency ?? "CNY"} /></label>
          <label className="field">金额<input name="amount" type="number" min="0.01" step="0.01" required={editor.type === "cash"} placeholder={editor.type === "budget" ? "留空可取消预算" : undefined} defaultValue={editor.type === "budget" ? editor.limit === null ? "" : editor.limit / 100 : editor.entry ? editor.entry.amountMinor / 100 : ""} /></label></div>
        {error && <p className="notice page-error" role="alert">{error}</p>}
        <div className="form-actions"><button className="button primary" disabled={saving}>保存</button></div>
      </form>
    </Modal>}
  </>;
}
