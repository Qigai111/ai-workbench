import { SUB2API_MONEY_SCALE } from "@/lib/sub2api";
import type { Sub2ApiUsage as Usage } from "@/lib/types";

function money(value: number | null | undefined, currency: string | null | undefined): string {
  if (value == null || !currency) return "未知";
  return `${currency} ${(value / SUB2API_MONEY_SCALE).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 8 })}`;
}

function count(value: number | null | undefined): string {
  return value == null ? "未知" : value.toLocaleString("zh-CN");
}

export function Sub2ApiUsage({ usage, showHistory }: { usage: Usage | null; showHistory: boolean }) {
  const snapshot = usage?.snapshot;
  const currency = snapshot?.currency;
  const today = snapshot?.today;
  const total = snapshot?.total;
  return <>
    <dl className="sub2api-metrics">
      <div><dt>账户钱包余额</dt><dd>{money(snapshot?.walletBalance, currency)}</dd></div>
      <div><dt>{usage?.status === "error" ? "上次同步时的当日实扣" : "站点今日实扣"}</dt><dd>{money(today?.actualCost, currency)}</dd></div>
      <div><dt>Key 累计实扣</dt><dd>{money(total?.actualCost, currency)}</dd></div>
    </dl>
    {(today || total) && <div className="resource-footer sub2api-counts">
      {today && <span>站点当日：{count(today.requests)} 次 · {count(today.tokens)} Tokens</span>}
      {total && <span>Key 累计：{count(total.requests)} 次 · {count(total.tokens)} Tokens</span>}
    </div>}
    {showHistory && Boolean(snapshot?.days.length) && <details className="sub2api-history">
      <summary>按日用量（站点日期）</summary>
      <div className="table-wrap"><table>
        <thead><tr><th>日期</th><th>请求数</th><th>Tokens</th><th>实扣</th></tr></thead>
        <tbody>{snapshot?.days.map((day) => <tr key={day.date}>
          <td>{day.date}</td><td>{count(day.requests)}</td><td>{count(day.tokens)}</td><td>{money(day.actualCost, currency)}</td>
        </tr>)}</tbody>
      </table></div>
    </details>}
  </>;
}
