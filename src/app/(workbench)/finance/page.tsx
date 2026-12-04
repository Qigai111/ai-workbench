"use client";

import { useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Sparkles } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { FinanceSummary } from "@/components/FinanceSummary";
import { Modal } from "@/components/Modal";
import { SubscriptionsPanel } from "@/components/SubscriptionsPanel";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import type { Subscription } from "@/lib/types";
import { billingMoney, cashKinds, minorToCost, parseMinor, type CashEntry, type MonthBill, type SubscriptionCatalog } from "@/lib/finance";
import { stepUsagePeriod } from "@/lib/usage-analytics";
import discoverStyles from "@/app/(workbench)/discover/discover.module.css";

interface SpendReviewData {
  review: {
    verdict: string;
    healthLabel: string;
    highlights: string[];
    suggestions: string[];
    channelTips: string[];
  };
  cached: boolean;
  model: string;
  createdAt: string;
  remainingToday: number;
}

function SpendReviewSection() {
  const aiStatus = useApi<{ enabled: boolean; remainingToday: number }>("/api/site-ai/config", { enabled: false, remainingToday: 0 });
  const [data, setData] = useState<SpendReviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function runReview(force = false) {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<SpendReviewData>("/api/ai/spend-review", {
        method: "POST",
        body: JSON.stringify({ force }),
      });
      setData(res);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "账单体检失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className={discoverStyles.spendReviewPanel} aria-label="AI 账单与订阅体检">
      <div className={discoverStyles.cardHead}>
        <div>
          <h2>AI 账单与订阅体检</h2>
          <p className={discoverStyles.cardSub}>仅汇总本月预算、在用订阅与模型花费占比（不传任何密钥或账号地址），按需生成省钱建议。</p>
        </div>
        <div className={discoverStyles.actionRow}>
          {data && (
            <button type="button" className="button small" disabled={loading || !aiStatus.data.enabled} onClick={() => void runReview(true)}>
              <RefreshCw size={14} className={loading ? "sync-spinner" : undefined} aria-hidden="true" />
              重新诊断
            </button>
          )}
          <button type="button" className="button small primary" disabled={loading || !aiStatus.data.enabled} onClick={() => void runReview(false)}>
            <Sparkles size={14} aria-hidden="true" />
            {loading ? "正在分析账单…" : data ? "查看最新体检" : "开始 AI 账单体检"}
          </button>
        </div>
      </div>

      {!aiStatus.data.enabled && (
        <p className="secondary-text">站长尚未启用站点 AI 引擎，启用后可一键诊断冗余订阅与模型开销。</p>
      )}
      {error && <p className="notice" role="alert">{error}</p>}

      {data && (
        <div className={discoverStyles.aiBox}>
          <div className={discoverStyles.cardHead}>
            <span className={discoverStyles.aiBadge}>
              <Sparkles size={15} aria-hidden="true" />
              {data.review.healthLabel} · {data.model}
            </span>
            <span className="tag">{data.cached ? "今日缓存" : "实时生成"} · 今日剩余 {data.remainingToday} 次</span>
          </div>
          <p className={discoverStyles.itemSummary}><strong>{data.review.verdict}</strong></p>
          <div>
            <p className={discoverStyles.itemMuted} style={{ marginBottom: 4 }}><strong>账单观察</strong></p>
            <ul className={discoverStyles.stepList}>
              {data.review.highlights.map((item, idx) => <li key={idx}>{item}</li>)}
            </ul>
          </div>
          <div>
            <p className={discoverStyles.itemMuted} style={{ marginBottom: 4 }}><strong>优化建议</strong></p>
            <ol className={discoverStyles.stepList}>
              {data.review.suggestions.map((item, idx) => <li key={idx}>{item}</li>)}
            </ol>
          </div>
          {data.review.channelTips.length > 0 && (
            <div>
              <p className={discoverStyles.itemMuted} style={{ marginBottom: 4 }}><strong>站内省钱渠道参考</strong></p>
              <ul className={discoverStyles.stepList}>
                {data.review.channelTips.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

type Editor = { type: "budget"; currency: string; limit: number | null } | { type: "cash"; entry?: CashEntry; subscription?: Subscription };

export default function FinancePage() {
  const [month, setMonth] = useState("");
  const query = useApi<(MonthBill & { catalog: SubscriptionCatalog }) | null>(`/api/finance?include=subscriptions${month ? `&month=${month}` : ""}`, null);
  const bill = query.data;
  const [editor, setEditor] = useState<Editor | null>(null);
  const [detail, setDetail] = useState<"cash" | "cost">("cash");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = month || query.data?.month || "";
  const latest = query.lastData?.today.slice(0, 7);

  const openEditor = (next: Editor) => { setError(""); setMessage(""); setEditor(next); };
  async function write(body: object, newMonth?: string) {
    setError("");
    setSaving(true);
    try {
      await apiRequest("/api/finance", { method: "POST", body: JSON.stringify(body) });
      setEditor(null);
      if (newMonth) { setDetail("cash"); setMessage("付款记录已保存"); }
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
    <WorkspaceHeader area="finance"><div className="month-picker">
      <button className="icon-button" title="上个月" aria-label="上个月" disabled={!selected || selected <= "1000-01"} onClick={() => setMonth(stepUsagePeriod("month", `${selected}-01`, -1).slice(0, 7))}><ChevronLeft size={17} /></button>
      <div className="field"><input aria-label="账单月份" type="month" value={selected} min="1000-01" max={latest} onChange={(event) => { if (event.target.validity.valid) setMonth(event.target.value); }} /></div>
      <button className="icon-button" title="下个月" aria-label="下个月" disabled={!selected || selected === latest} onClick={() => setMonth(stepUsagePeriod("month", `${selected}-01`, 1).slice(0, 7))}><ChevronRight size={17} /></button>
    </div>{latest && selected !== latest && <button className="button small" onClick={() => setMonth("")}>回到本月</button>}</WorkspaceHeader>
    {(query.error || (!editor && error)) && <p className="notice page-error" role="alert">{query.error || error}{query.error && <> <button className="button small" onClick={() => void query.refresh()}>重新读取</button></>}</p>}
    {message && <p className="library-feedback secondary" role="status">{message}</p>}
    {!bill && !query.error && <p className="empty" role="status">正在读取账单…</p>}
    <nav className="ledger-jump" aria-label="本页位置"><a className="text-link" href="#bill-details">月度明细 ↓</a><a className="text-link" href="#subscriptions">订阅管理 ↓</a></nav>
    {bill && <FinanceSummary bill={bill} onBudget={(currency, limit) => openEditor({ type: "budget", currency, limit })} />}
    <div className="ledger-layout">
      <section className="panel ledger-panel" id="bill-details" aria-labelledby="bill-detail-heading">
        <div className="panel-header"><div><h2 id="bill-detail-heading">月度明细</h2>{selected && <p>{selected}</p>}</div><button className="button small primary" disabled={!bill} onClick={() => openEditor({ type: "cash" })}><Plus size={15} aria-hidden="true" />记一笔付款</button></div>
        <div className="ledger-controls" role="group" aria-label="账单明细类型"><button type="button" aria-pressed={detail === "cash"} onClick={() => setDetail("cash")}>付款记录</button><button type="button" aria-pressed={detail === "cost"} onClick={() => setDetail("cost")}>使用成本明细</button></div>
        {detail === "cost" && bill && (bill.rows.length ? <div className="table-wrap"><table><thead><tr><th>服务</th><th>类型</th><th>已记录金额</th><th>数据缺口</th></tr></thead><tbody>
          {bill.rows.map((row) => <tr key={row.key}><td>{row.title}</td><td>{row.kind === "api" ? "API 实扣" : "套餐分摊"}</td><td>{billingMoney(row.amount, row.currency ?? "")}</td><td>{row.gap ? <details><summary>{row.gap} · {row.dates.length} 天</summary><div className="finance-dates">{row.dates.join("、")}</div></details> : "—"}</td></tr>)}
        </tbody></table></div> : <p className="empty">这个月没有使用成本记录。</p>)}
        {detail === "cash" && bill && (bill.cash.length ? <div className="table-wrap"><table><thead><tr><th>日期</th><th>项目</th><th>类型</th><th>金额</th><th>操作</th></tr></thead><tbody>
          {bill.cash.map((entry) => <tr key={entry.id}><td>{entry.paidOn}</td><td>{entry.title}</td><td>{cashKinds[entry.kind]}</td><td>{billingMoney(minorToCost(entry.amountMinor) * (entry.kind === "refund" ? -1 : 1), entry.currency)}</td><td><div className="finance-toolbar"><button className="button small" onClick={() => openEditor({ type: "cash", entry })}>编辑</button><button className="button small danger" disabled={saving} onClick={() => { if (window.confirm(`删除“${entry.title}”的付款记录？`)) void write({ action: "removeCash", id: entry.id }); }}>删除</button></div></td></tr>)}
        </tbody></table></div> : <p className="empty">这个月尚未登记付款。</p>)}
      </section>
      <SubscriptionsPanel catalog={query.lastData?.catalog} today={query.lastData?.today} loading={query.loading} onChange={query.refresh} canRecord={Boolean(bill)} onRecordPayment={(subscription) => openEditor({ type: "cash", subscription })} />
    </div>
    <SpendReviewSection />
    {editor && bill && <Modal title={editor.type === "budget" ? `${bill.month} 月预算` : editor.entry ? "编辑付款" : "记一笔付款"} onClose={() => { if (!saving) setEditor(null); }}>
      <form className="form" onSubmit={submit}>
        {editor.type === "cash" && <>
          <label className="field">项目<input name="title" required maxLength={100} defaultValue={editor.entry?.title ?? editor.subscription?.name} /></label>
          <div className="form-row"><label className="field">付款日<input name="date" type="date" required min="1000-01-01" max={bill.today} defaultValue={editor.entry?.paidOn ?? bill.end} /></label>
            <div className="field"><label htmlFor="payment-kind">类型</label><select id="payment-kind" name="kind" defaultValue={editor.entry?.kind}>{Object.entries(cashKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div></div>
        </>}
        <div className="form-row"><label className="field">币种<input name="currency" required pattern="[A-Za-z]{3}" maxLength={3} readOnly={editor.type === "budget" && Boolean(editor.currency)} defaultValue={editor.type === "budget" ? editor.currency || "CNY" : editor.entry?.currency ?? editor.subscription?.currency ?? "CNY"} /></label>
          <label className="field">{editor.type === "budget" ? "预算金额" : "实际付款金额"}<input name="amount" type="number" min="0.01" step="0.01" required={editor.type === "cash" || editor.limit === null} placeholder={editor.type === "budget" && editor.limit !== null ? "留空可取消预算" : undefined} defaultValue={editor.type === "budget" ? editor.limit === null ? "" : editor.limit / 100 : editor.entry ? editor.entry.amountMinor / 100 : ""} /></label></div>
        {error && <p className="notice page-error" role="alert">{error}</p>}
        <div className="form-actions"><button className="button primary" disabled={saving}>保存</button></div>
      </form>
    </Modal>}
  </>;
}
