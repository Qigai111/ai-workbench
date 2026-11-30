"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { billingMoney, minorToCost, type MonthBill } from "@/lib/finance";

const budgetStatus = { unset: "未设预算", unknown: "数据不足", ok: "预算内", near: "接近预算", limit: "已达预算", over: "已超预算" };
const percentage = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 });

export function FinanceSummary({ bill, home = false, onBudget, children }: {
  bill: MonthBill; home?: boolean; onBudget?: (currency: string, limit: number | null) => void; children?: ReactNode;
}) {
  const [currency, setCurrency] = useState("");
  const item = bill.currencies.find((row) => row.currency === currency) ?? bill.currencies.find((row) => row.budgetMinor !== null) ?? bill.currencies[0];
  const ratio = item && item.budgetMinor !== null && item.budgetMinor > 0 && item.cost !== null && !item.partial ? item.cost / minorToCost(item.budgetMinor) : null;
  const budget = item && item.budgetMinor !== null ? billingMoney(minorToCost(item.budgetMinor), item.currency) : "未设置";
  return <section className="panel ledger-panel" aria-label="花费和预算">
    <div className="panel-header"><div><h2>{home ? "本月账单与续费" : "花费与预算"}</h2><p>{bill.start} 至 {bill.end} · 北京时间</p></div>
      {home && <Link className="text-link" href="/finance">查看月账单 →</Link>}
      {onBudget && <button className="button small" onClick={() => onBudget("", null)}>{item ? "添加币种预算" : "设置预算"}</button>}
    </div>
    {item ? <div className="finance-card">
      <div className="finance-card-head">
        {bill.currencies.length > 1 ? <label className="currency-picker">汇总币种<select value={item.currency} onChange={(event) => setCurrency(event.target.value)} aria-label="汇总币种">
          {bill.currencies.map((row) => <option key={row.currency}>{row.currency}</option>)}
        </select></label> : <h3>{item.currency}</h3>}
        <span className={`tag ${item.state === "over" ? "danger" : item.state === "near" || item.state === "limit" ? "warn" : ""}`}>{budgetStatus[item.state]}</span>
      </div>
      <dl className="finance-amounts">
        <div><dt>{item.partial ? "已记录使用成本" : "使用成本"}</dt><dd>{billingMoney(item.cost, item.currency)}</dd></div>
        <div><dt>已记录实付净额</dt><dd>{item.cash === null ? "未记录" : billingMoney(item.cash, item.currency)}</dd></div>
        <div><dt>预算</dt><dd>{onBudget ? <button type="button" className="inline-value" aria-label={`编辑 ${item.currency} 预算`} onClick={() => onBudget(item.currency, item.budgetMinor)}>{budget}</button> : budget}</dd></div>
        <div><dt>剩余预算</dt><dd>{item.budgetMinor === null ? "—" : billingMoney(item.remaining, item.currency)}</dd></div>
      </dl>
      {ratio !== null && <div className="budget-usage"><span>预算使用率 {percentage.format(ratio)}</span>
        <div className="plan-bar" aria-hidden="true"><div className={`plan-bar-fill${ratio > 1 ? " critical" : ratio >= 0.8 ? " warning" : ""}`} style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }} /></div></div>}
      {!home && <p className="secondary">API 实扣 {billingMoney(item.api, item.currency)} · 套餐分摊 {billingMoney(item.subscriptions, item.currency)}</p>}
    </div> : <p className="empty">暂无可汇总的金额。</p>}
    {(item?.partial || (!item && bill.rows.some((row) => !row.untracked && row.gap))) && <p className="finance-note">部分费用数据缺失，可在使用成本明细中查看。</p>}
    {bill.rows.some((row) => row.untracked) && <p className="finance-note">汇总不含未同步实际扣款的账户，详情见使用成本明细。</p>}
    {children}
  </section>;
}
