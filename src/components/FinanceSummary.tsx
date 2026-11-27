import Link from "next/link";
import { billingMoney, minorToCost, type MonthBill } from "@/lib/finance";

const budgetStatus = { unset: "未设预算", unknown: "数据不足", ok: "预算内", near: "接近预算", limit: "已达预算", over: "已超预算" };
const percentage = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 });

export function FinanceSummary({ bill, home = false }: { bill: MonthBill; home?: boolean }) {
  return <section className="panel" aria-label="花费和预算">
    <div className="panel-header"><div><h2>{home ? "本月花费与预算" : "花费与预算"}</h2><p>{bill.start} 至 {bill.end} · 北京时间</p></div>
      {home && <Link className="button small" href="/finance">查看月账单</Link>}
    </div>
    {bill.currencies.length ? <div className="panel-body finance-cards">
      {bill.currencies.map((item) => {
        const ratio = item.budgetMinor && item.cost !== null && !item.partial ? item.cost / minorToCost(item.budgetMinor) : null;
        return <article key={item.currency} className="finance-card">
        <div className="finance-card-head"><h3>{item.currency}</h3><span className={`tag ${item.state === "over" ? "danger" : item.state === "near" || item.state === "limit" ? "warn" : ""}`}>{budgetStatus[item.state]}</span></div>
        <dl className="finance-amounts">
          <div><dt>{item.partial ? "已记录使用成本" : "使用成本"}</dt><dd>{billingMoney(item.cost, item.currency)}</dd></div>
          <div><dt>已记录实付净额</dt><dd>{item.cash === null ? "未记录" : billingMoney(item.cash, item.currency)}</dd></div>
          <div><dt>预算</dt><dd>{item.budgetMinor === null ? "未设置" : billingMoney(minorToCost(item.budgetMinor), item.currency)}</dd></div>
          <div><dt>剩余预算</dt><dd>{item.budgetMinor === null ? "—" : billingMoney(item.remaining, item.currency)}</dd></div>
        </dl>
        {ratio !== null && <div className="budget-usage"><span>预算使用率 {percentage.format(ratio)}</span>
          <div className="plan-bar" aria-hidden="true"><div className={`plan-bar-fill${ratio > 1 ? " critical" : ratio >= 0.8 ? " warning" : ""}`} style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }} /></div></div>}
        {!home && <p className="secondary">API 实扣 {billingMoney(item.api, item.currency)} · 套餐分摊 {billingMoney(item.subscriptions, item.currency)}</p>}
      </article>; })}
    </div> : <p className="empty">暂无可汇总的金额。</p>}
    {bill.rows.some((row) => row.gap) && <p className="panel-body secondary">部分费用数据缺失，详情见账单的数据缺口。</p>}
  </section>;
}
