import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SUB2API_MONEY_SCALE } from "@/lib/sub2api";
import { usagePeriods } from "@/lib/usage-analytics";
import type { UsageOverview as UsageSummary } from "@/lib/usage-overview";

const compact = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function costLabel(currency: string, amount: number) {
  const value = amount / SUB2API_MONEY_SCALE;
  return `${currency} ${value !== 0 && Math.abs(value) < 0.01 ? value.toFixed(8).replace(/0+$/, "") : money.format(value)}`;
}

function Trend({ trend }: { trend: UsageSummary["trend"] }) {
  const currencies = [...new Set(trend.flatMap(({ costs }) => costs.map(([currency]) => currency)))].sort();
  if (!currencies.length) return <p className="empty">无实扣记录</p>;
  return <div className="overview-trends">{currencies.map((currency) => {
    const values = trend.map(({ costs }) => costs.find(([unit]) => currency === unit)?.[1] ?? null);
    const high = Math.max(0, ...values.map((value) => value ?? 0));
    const low = Math.min(0, ...values.map((value) => value ?? 0));
    const scale = high - low || 1;
    return <div key={currency}>
      <div className="overview-trend-caption"><span>{currency}</span><span>{costLabel(currency, high)}</span></div>
      <div className="overview-trend-bars" role="list" aria-label={`${currency} 每日实扣`}>{trend.map(({ date }, index) => {
        const value = values[index];
        const caption = value === null ? "无数据" : costLabel(currency, value);
        return <div key={date} className="overview-trend-day" role="listitem" title={`${date} · ${caption}`} aria-label={`${date} · ${caption}`}>
          <div className="overview-trend-track" aria-hidden="true">
            {value !== null && <span className={value === high && high > 0 ? "peak" : undefined}
              style={{ bottom: `${100 * (Math.min(0, value) - low) / scale}%`, height: `${100 * Math.abs(value) / scale}%` }} />}
          </div>
          <time dateTime={date}>{date.slice(5).replace("-", "/")}</time>
        </div>;
      })}</div>
    </div>;
  })}</div>;
}

export function UsageOverview({ usage }: { usage: UsageSummary }) {
  if (!usage.accountCount) return <section className="overview-panel"><h2>还没有 Sub2API 用量</h2><p className="secondary-text">添加中转站账户后，这里会显示实扣、趋势和模型排行。</p><Link className="text-link" href="/ai">管理账户 <ArrowUpRight size={14} /></Link></section>;
  return <section className="overview-usage" aria-label="Sub2API 使用概况">
    <div className="overview-kpis">
      {usage.periods.map(({ period, costs, requests, tokens, reported, possible }) => <div className="overview-panel overview-kpi" key={period}>
        <h2>{usagePeriods[period]}实扣</h2>
        <strong>{costs.length ? costs.map(([currency, amount]) => <span key={currency}>{costLabel(currency, amount)}</span>) : "无数据"}</strong>
        <span className="secondary-text">{requests === null ? "请求数无数据" : `${requests.toLocaleString("zh-CN")} 次请求`} · {tokens === null ? "Tokens 无数据" : `${compact.format(tokens)} Tokens`}</span>
        {reported < possible && <span className="overview-coverage">实扣覆盖 {reported}/{possible} 个账户日</span>}
      </div>)}
    </div>
    <div className="overview-insights">
      <section className="overview-panel"><h2>最近 7 天实扣趋势</h2><Trend trend={usage.trend} /></section>
      <section className="overview-panel"><h2>本月模型实扣排行</h2>
        {usage.ranking.length ? usage.ranking.map(({ currency, models }) => <ol className="overview-ranking" key={currency} aria-label={`${currency} 模型排行`}>
          {models.map(([model, cost]) => <li key={model}><span>{model}</span><strong>{costLabel(currency, cost)}</strong></li>)}
        </ol>) : <p className="empty">无模型实扣明细</p>}
        {usage.incompleteModels && <p className="overview-coverage">部分日期缺少模型实扣明细</p>}
      </section>
    </div>
  </section>;
}
