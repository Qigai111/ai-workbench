"use client";

import { useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, Sparkles } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { FinanceSummary } from "@/components/FinanceSummary";
import { Modal } from "@/components/Modal";
import { SubscriptionsPanel } from "@/components/SubscriptionsPanel";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { CURRENCY_OPTIONS } from "@/lib/connect-guides";
import type { Subscription } from "@/lib/types";
import { cashKinds, parseMinor, type CashEntry, type CashKind, type MonthBill, type SubscriptionCatalog } from "@/lib/finance";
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

type Editor =
  | { type: "budget"; currency: string; limit: number | null; inheritedFrom?: string | null }
  | { type: "cash"; entry?: CashEntry; subscription?: Subscription };

const BUDGET_PRESETS: Record<string, readonly number[]> = {
  CNY: [100, 200, 300, 500, 1000],
  USD: [20, 50, 100, 200],
};

export default function FinancePage() {
  const [month, setMonth] = useState("");
  const query = useApi<(MonthBill & { catalog: SubscriptionCatalog }) | null>(`/api/finance?include=subscriptions${month ? `&month=${month}` : ""}`, null);
  const bill = query.data;
  const [editor, setEditor] = useState<Editor | null>(null);
  const [budgetCurrency, setBudgetCurrency] = useState("CNY");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [paymentKind, setPaymentKind] = useState<CashKind>("subscription");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = month || query.data?.month || "";
  const latest = query.lastData?.today.slice(0, 7);
  const paymentCurrency = editor?.type === "cash" ? editor.entry?.currency || editor.subscription?.currency || "CNY" : "CNY";
  const canLinkPayment = paymentKind === "subscription" || paymentKind === "refund";

  const openEditor = (next: Editor) => {
    setError("");
    setMessage("");
    if (next.type === "budget") {
      const code = next.currency || "CNY";
      setBudgetCurrency(code);
      setBudgetAmount(next.limit !== null ? String(next.limit / 100) : "");
    } else {
      setPaymentKind(next.entry?.kind ?? "subscription");
    }
    setEditor(next);
  };

  async function write(body: object, options?: { newMonth?: string; successMsg?: string }) {
    setError("");
    setSaving(true);
    try {
      await apiRequest("/api/finance", { method: "POST", body: JSON.stringify(body) });
      setEditor(null);
      if (options?.successMsg) setMessage(options.successMsg);
      if (options?.newMonth && options.newMonth !== selected) setMonth(options.newMonth);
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
      if (editor.type === "budget") {
        const amount = budgetAmount.trim();
        const currency = budgetCurrency.trim().toUpperCase();
        void write(
          { action: "budget", month: bill.month, currency, limitMinor: amount ? parseMinor(amount) : null },
          { successMsg: amount ? `${bill.month} 月 ${currency} 预算已保存` : "预算已清除" },
        );
      } else {
        const amount = value("amount");
        const currency = value("currency").toUpperCase();
        const paidOn = value("date");
        const subscriptionId = Number(value("subscription")) || null;
        void write(
          { action: "cash", id: editor.entry?.id, paidOn, title: value("title"), kind: paymentKind, currency, amountMinor: parseMinor(amount), subscriptionId },
          { newMonth: paidOn.slice(0, 7), successMsg: "付款记录已保存" },
        );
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
    {bill && (
      <FinanceSummary
        bill={bill}
        subscriptions={query.lastData?.catalog.subscriptions}
        onBudget={(currency, limit, inheritedFrom) => openEditor({ type: "budget", currency, limit, inheritedFrom })}
      />
    )}
    <SubscriptionsPanel catalog={query.lastData?.catalog} today={query.lastData?.today} month={selected} bill={bill} loading={query.loading}
      onChange={query.refresh} paymentPending={saving}
      onRecordPayment={(subscription) => openEditor({ type: "cash", subscription })}
      onEditPayment={(entry) => openEditor({ type: "cash", entry })}
      onDeletePayment={(entry) => {
        if (window.confirm(`删除“${entry.title}”的付款记录？`)) void write({ action: "removeCash", id: entry.id }, { successMsg: "付款记录已删除" });
      }} />
    <SpendReviewSection />
    {editor && bill && <Modal title={editor.type === "budget" ? `设置 ${bill.month} 月预算` : editor.entry ? "编辑付款" : editor.subscription ? `登记付款 · ${editor.subscription.name}` : "记一笔付款"} onClose={() => { if (!saving) setEditor(null); }}>
      <form className="form" onSubmit={submit}>
        {editor.type === "budget" ? (
          <>
            <p className="secondary-text" style={{ margin: 0 }}>
              默认按人民币（¥）设置月度预算；跨入下个月若未重设，系统会自动沿用最近一次的月预算。
            </p>
            {editor.inheritedFrom && (
              <p className="notice" style={{ margin: 0 }}>
                当前月正在沿用 <strong>{editor.inheritedFrom}</strong> 月预算，保存后将更新为 {bill.month} 月起的新预算。
              </p>
            )}
            <div className="form-row">
              <div className="field">
                <label htmlFor="budget-currency">预算币种</label>
                <select
                  id="budget-currency"
                  value={budgetCurrency}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    setBudgetCurrency(nextCode);
                    const explicit = bill.currencies.find((c) => c.currency === nextCode && c.budgetMinor !== null);
                    const inherited = bill.inheritedBudgets?.find((b) => b.currency === nextCode);
                    const nextMinor = explicit?.budgetMinor ?? inherited?.limitMinor ?? null;
                    setBudgetAmount(nextMinor !== null ? String(nextMinor / 100) : "");
                  }}
                >
                  {CURRENCY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                </select>
              </div>
              <label className="field">
                月预算金额（{budgetCurrency === "CNY" ? "¥" : budgetCurrency}）
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  placeholder={budgetCurrency === "CNY" ? "例如 300 或 500" : "例如 50"}
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                />
              </label>
            </div>
            {(BUDGET_PRESETS[budgetCurrency] ?? []).length > 0 && (
              <div className="budget-presets" role="group" aria-label="快捷预算金额">
                <span className="secondary-text" style={{ fontSize: 13 }}>快捷填入：</span>
                {(BUDGET_PRESETS[budgetCurrency] ?? []).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={discoverStyles.chipBtn}
                    aria-pressed={budgetAmount === String(preset)}
                    onClick={() => setBudgetAmount(String(preset))}
                  >
                    {budgetCurrency === "CNY" ? `¥${preset}` : `$${preset}`}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <label className="field">
              项目名称
              <input name="title" required maxLength={100} defaultValue={editor.entry?.title ?? editor.subscription?.name ?? ""} placeholder="例如：Gemini 共享合租 / 中转站充值" />
            </label>
            <div className="form-row">
              <label className="field">
                付款日
                <input
                  name="date"
                  type="date"
                  required
                  min="1000-01-01"
                  max={bill.today}
                  defaultValue={editor.entry?.paidOn ?? (bill.today <= bill.end ? bill.today : bill.end)}
                />
              </label>
              <div className="field">
                <label htmlFor="payment-kind">付款类型</label>
                <select id="payment-kind" value={paymentKind} onChange={(event) => setPaymentKind(event.target.value as CashKind)}>
                  {Object.entries(cashKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </div>
            </div>
            {canLinkPayment && <label className="field">
              关联订阅
              <select name="subscription" defaultValue={editor.entry?.subscriptionId ?? editor.subscription?.id ?? ""}>
                <option value="">未关联</option>
                {bill.catalog.subscriptions.map((item) => <option key={item.id} value={item.id}>{item.name}{item.archivedAt ? "（已归档）" : ""}</option>)}
              </select>
            </label>}
            <div className="form-row">
              <div className="field">
                <label htmlFor="payment-currency">支付币种</label>
                <select id="payment-currency" name="currency" defaultValue={paymentCurrency}>
                  {CURRENCY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                  {!CURRENCY_OPTIONS.some((c) => c.code === paymentCurrency) && <option value={paymentCurrency}>{paymentCurrency}</option>}
                </select>
              </div>
              <label className="field">
                实际付款金额
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="输入实际支付金额"
                  defaultValue={
                    editor.entry
                      ? editor.entry.amountMinor / 100
                      : editor.subscription?.priceMinor != null
                        ? editor.subscription.priceMinor / 100
                        : ""
                  }
                />
              </label>
            </div>
          </>
        )}
        {error && <p className="notice page-error" role="alert">{error}</p>}
        <div className="form-actions">
          {editor.type === "budget" && editor.limit !== null && (
            <button
              type="button"
              className="button danger"
              disabled={saving}
              style={{ marginRight: "auto" }}
              onClick={() => {
                if (window.confirm(`清除 ${budgetCurrency} 月预算设置？`)) {
                  void write(
                    { action: "budget", month: bill.month, currency: budgetCurrency, limitMinor: null, clearInherited: Boolean(editor.inheritedFrom) },
                    { successMsg: `${budgetCurrency} 预算已清除` },
                  );
                }
              }}
            >
              清除预算
            </button>
          )}
          <button type="button" className="button" disabled={saving} onClick={() => setEditor(null)}>取消</button>
          <button className="button primary" disabled={saving}>{saving ? "保存中…" : "保存"}</button>
        </div>
      </form>
    </Modal>}
  </>;
}
