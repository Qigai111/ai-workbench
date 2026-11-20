"use client";

import { useEffect, useState } from "react";
import { useApi } from "@/components/ClientPage";
import { TEAM_SPEND_SCALE, type TeamMember, type TeamReport } from "@/lib/team-spend";
import { usagePeriods, type UsagePeriod } from "@/lib/usage-analytics";
import styles from "./team.module.css";

type Metric = "requests" | "tokens";
const count = new Intl.NumberFormat("zh-CN");
const money = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 8 });

function amount(value: number | null | undefined) {
  return value == null ? "未报告" : money.format(value / TEAM_SPEND_SCALE);
}

function compare(a: number | null, b: number | null) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

function UsageRanking({ users, metric, periodDays }: { users: TeamMember[]; metric: Metric; periodDays: number }) {
  const ranked = [...users].sort((a, b) => compare(a[metric], b[metric]) || a.label.localeCompare(b.label));
  const high = ranked[0]?.[metric] ?? 0;
  if (!ranked.some((member) => member[metric] !== null)) return <p className="empty">本周期暂无已报告用量</p>;
  return <ol className={styles.usageRanking}>{ranked.map((member, index) => {
    const value = member[metric];
    const days = metric === "requests" ? member.requestDays : member.tokenDays;
    return <li key={member.label}>
      <span className={styles.name}><span className={styles.rank} aria-hidden="true">{value !== null ? index + 1 : "—"}</span>{member.label}</span>
      <span className={styles.rankingValue}>{value === null ? "未报告" : count.format(value)}</span>
      <span className={styles.meter} aria-hidden="true"><i style={{ width: `${high > 0 ? (value ?? 0) / high * 100 : 0}%` }} /></span>
      <small>{days}/{periodDays} 天有记录</small>
    </li>;
  })}</ol>;
}

function CostRanking({ users, currency, periodDays }: { users: TeamMember[]; currency: string; periodDays: number }) {
  const ranked = users.map((member) => ({ member, cost: member.costs.find((item) => item.currency === currency) }))
    .sort((a, b) => compare(a.cost?.knownTotal ?? null, b.cost?.knownTotal ?? null) || a.member.label.localeCompare(b.member.label));
  return <>
    {!ranked.some(({ cost }) => cost?.knownTotal != null) && <p className="empty">该币种本周期暂无已知金额</p>}
    <p className={styles.scrollHint}>左右滑动查看费用明细</p>
    <div className={styles.costTableWrap} role="region" aria-label={`${currency} 花费明细`} tabIndex={0}>
      <table className={styles.costTable}>
        <thead><tr><th scope="col">成员</th><th scope="col">已记录花费</th><th scope="col">API 实扣</th><th scope="col">套餐日均</th><th scope="col">套餐分摊</th></tr></thead>
        <tbody>{ranked.map(({ member, cost }, index) => <tr key={member.label}>
          <th scope="row"><span className={styles.name}><span className={styles.rank} aria-hidden="true">{cost?.knownTotal != null ? index + 1 : "—"}</span>{member.label}</span></th>
          <td><strong>{amount(cost?.knownTotal)}</strong>{cost?.knownTotal != null && cost.isPartial && <small>部分金额已知</small>}</td>
          <td>{amount(cost?.apiCost)}{cost && cost.apiDays > 0 && <small>{cost.apiDays}/{periodDays} 天有实扣</small>}
            {!!cost?.apiMissingRows && <small>{cost.apiMissingRows} 条记录缺少金额</small>}
            {member.unpricedApiRows > 0 && <small>{member.unpricedApiRows} 条记录缺少币种</small>}</td>
          <td>{amount(cost?.subscriptionDailyAverage)}</td>
          <td>{amount(cost?.subscriptionCost)}{!!cost?.subscriptionCount && <small>{cost.subscriptionCount} 项已分摊</small>}
            {!!cost?.unpricedSubscriptions && <small>{cost.unpricedSubscriptions} 项有未知费用</small>}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}

function TeamRankings({ period, date, setToday, metric, setMetric, currencyChoice, setCurrencyChoice }: {
  period: UsagePeriod; date: string; setToday: (date: string) => void;
  metric: Metric; setMetric: (value: Metric) => void;
  currencyChoice: string; setCurrencyChoice: (value: string) => void;
}) {
  const { data, error } = useApi<TeamReport | null>(`/api/team-usage?period=${period}${date ? `&date=${encodeURIComponent(date)}` : ""}`, null);
  const reportedToday = data?.today;
  const currency = data?.currencies.includes(currencyChoice) ? currencyChoice : data?.currencies[0];

  // Keep the date control available while a new period is loading.
  useEffect(() => { if (reportedToday) setToday(reportedToday); }, [reportedToday, setToday]);
  if (error && !data) return <div className="notice page-error" role="alert">{error}</div>;
  if (!data) return <p className="empty" role="status">正在读取团队用量…</p>;

  const label = date ? ({ day: "当日", week: "当周", month: "当月" } as const)[period] : usagePeriods[period];
  const unknownCurrency = data.users.reduce((total, user) => total + user.unpricedApiRows, 0);
  return <>
    {error && <div className="notice page-error" role="alert">刷新失败，正在显示上次同步的排行。</div>}
    <p className={styles.periodLabel}>{data.start}{data.start !== data.end && ` 至 ${data.end}`} · 北京时间 · {data.users.length} 位成员</p>
    <section className={styles.section} aria-labelledby="spend-ranking-heading">
      <div className={styles.sectionHeader}><div><h2 id="spend-ranking-heading">{label}花费榜</h2><p>按所选币种的已记录花费排序。</p></div>
        {data.currencies.length > 1 ? <label className={styles.currencySelect}>花费币种<select className="analytics-input" value={currency} onChange={(event) => setCurrencyChoice(event.target.value)}>{data.currencies.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          : currency && <span className={styles.currencyLabel}>{currency}</span>}
      </div>
      {currency ? <CostRanking users={data.users} currency={currency} periodDays={data.periodDays} /> : <p className="empty">本周期暂无带币种的花费记录</p>}
      {!currency && unknownCurrency > 0 && <p className={styles.disclosure}>{unknownCurrency} 条 API 记录缺少币种。</p>}
      <p className={styles.disclosure}>已记录花费为 API 实扣与套餐分摊之和。月费和年费按自然月、自然年天数均摊，套餐日均显示所选周期最后一天的分摊额。账单或日期缺失时仅展示可确认金额。</p>
    </section>
    <section className={styles.section} aria-labelledby="usage-ranking-heading">
      <div className={styles.sectionHeader}><div><h2 id="usage-ranking-heading">{label}用量榜</h2><p>统计 Sub2API 已报告用量。</p></div>
        <div className="filters" role="group" aria-label="用量排行指标">{([["tokens", "Tokens"], ["requests", "请求数"]] as const).map(([key, name]) => <button key={key} type="button" className={`filter${metric === key ? " active" : ""}`} aria-pressed={metric === key} onClick={() => setMetric(key)}>{name}</button>)}</div>
      </div>
      <UsageRanking users={data.users} metric={metric} periodDays={data.periodDays} />
    </section>
  </>;
}

export default function TeamPage() {
  const [period, setPeriod] = useState<UsagePeriod>("day");
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [metric, setMetric] = useState<Metric>("tokens");
  const [currencyChoice, setCurrencyChoice] = useState("");
  return <>
    <div className="topbar"><div><h1>团队用量与花费</h1><p className="topbar-copy">按日、周、月查看成员用量和已记录花费。</p></div></div>
    <div className={styles.controls}>
      <div className="filters" role="group" aria-label="统计周期">{([["day", "日"], ["week", "周"], ["month", "月"]] as const).map(([key, label]) => <button key={key} type="button" className={`filter${period === key ? " active" : ""}`} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>)}</div>
      <div className={styles.dateControls}><label className={styles.currencySelect}>统计日期<input type="date" className="analytics-input" min="1000-01-01" max={today || undefined} value={date || today} disabled={!today} onChange={(event) => { if (event.target.validity.valid) setDate(event.target.value === today ? "" : event.target.value); }} /></label>
        {date && <button className="button small" type="button" onClick={() => setDate("")}>回到当前</button>}</div>
    </div>
    <TeamRankings key={`${period}:${date}`} period={period} date={date} setToday={setToday} metric={metric} setMetric={setMetric} currencyChoice={currencyChoice} setCurrencyChoice={setCurrencyChoice} />
  </>;
}
