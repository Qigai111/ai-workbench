"use client";

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, ChartColumnIncreasing, Layers3, WalletCards } from "lucide-react";
import { SUB2API_MONEY_SCALE } from "@/lib/sub2api";
import { usagePeriods, type UsageMetric, type UsagePeriod } from "@/lib/usage-analytics";
import { coverageIssues, type UsageCoverage } from "@/lib/usage-coverage";
import type { PeriodOverview, RankedAmount, UsageOverview as UsageSummary } from "@/lib/usage-overview";
import styles from "./UsageOverview.module.css";

const compact = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 2 });
const count = new Intl.NumberFormat("zh-CN");
const money = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shortDate = (date: string) => date.slice(5).replace("-", "/");
const modelMetrics = { requests: "请求数", tokens: "Tokens", actualCost: "实扣" } satisfies Record<UsageMetric, string>;
const modelMetricKeys = Object.keys(modelMetrics) as UsageMetric[];
const issueKeys = Object.keys(coverageIssues) as (keyof typeof coverageIssues)[];

function amountLabel(amount: number) {
  const value = amount / SUB2API_MONEY_SCALE;
  return value !== 0 && Math.abs(value) < 0.01 ? value.toFixed(8).replace(/0+$/, "") : money.format(value);
}

function Trend({ report }: { report: PeriodOverview }) {
  const currencies = [...new Set(report.trend.flatMap(({ costs }) => costs.map(([unit]) => unit)))].sort();
  const [choice, setChoice] = useState("");
  const [inspected, setInspected] = useState<string | null>(null);
  const currency = currencies.includes(choice) ? choice : currencies[0];
  const values = report.trend.map(({ costs }) => costs.find(([unit]) => currency === unit)?.[1] ?? null);
  const reported = values.filter((value) => value !== null);
  const peak = reported.length ? Math.max(...reported) : null;
  const high = Math.max(0, peak ?? 0);
  const low = Math.min(0, ...reported);
  const scale = high - low || 1;
  const point = inspected ? report.trend.findIndex(({ date }) => date === inspected) : values.indexOf(peak);
  const value = values[point];
  const pointLabel = (index: number) => values[index] === null ? "无数据" : `${currency} ${amountLabel(values[index]!)}`;
  return <section className={styles.panel} aria-label="实扣趋势">
    <div className={styles.sectionHead}><h2><ChartColumnIncreasing size={17} aria-hidden="true" />{report.period === "day" ? "最近 7 天" : usagePeriods[report.period]}实扣趋势</h2>
      {currencies.length > 1 && <select className="analytics-input" aria-label="趋势币种" value={currency} onChange={(event) => { setChoice(event.target.value); setInspected(null); }}>
        {currencies.map((unit) => <option key={unit}>{unit}</option>)}
      </select>}
    </div>
    {peak === null ? <p className="empty">这段时间没有实扣记录</p> : <>
      <p className={styles.readout} aria-live="polite">{point >= 0 && <><time dateTime={report.trend[point].date}>{shortDate(report.trend[point].date)}</time> <strong>{pointLabel(point)}</strong> {value === peak && <span>最高实扣</span>}</>}</p>
      <div className={styles.chart} style={{ "--zero": `${100 * -low / scale}%` } as CSSProperties}>
      <div className={styles.axis} aria-hidden="true"><span>{amountLabel(high)}</span><span>{amountLabel(low)}</span></div>
      <div className={styles.plot} style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }}>
        {report.trend.map(({ date }, i) => {
          const amount = values[i];
          const label = `${date} · ${pointLabel(i)}`;
          return <button key={date} type="button" aria-label={label} title={label} aria-pressed={date === inspected}
            onClick={() => setInspected(date === inspected ? null : date)}>
            <span className={styles.track} aria-hidden="true">
              {amount !== null && <span className={amount === peak ? styles.peak : undefined}
                style={{ bottom: `${100 * (Math.min(0, amount) - low) / scale}%`, height: `${100 * Math.abs(amount) / scale}%` }} />}
            </span>
            <time dateTime={date}>{(values.length <= 8 || i === 0 || i === values.length - 1 || (i % 7 === 0 && i < values.length - 2)) && shortDate(date)}</time>
          </button>;
        })}
      </div>
      </div>
    </>}
  </section>;
}

function RankList({ rows, label, format }: { rows: RankedAmount[]; label: string; format: (amount: number) => string }) {
  const largest = Math.max(...rows.map(({ amount }) => Math.abs(amount)));
  return <ol className={styles.ranks} aria-label={label}>
    {rows.map(({ key, name, amount }) => <li key={key}>
      <div className={styles.rankRow}><span>{name}</span><strong>{format(amount)}</strong></div>
      <div className={styles.rankTrack} aria-hidden="true"><i style={{ width: `${largest ? Math.abs(amount) / largest * 100 : 0}%` }} /></div>
    </li>)}
  </ol>;
}

function CostRanking({ title, groups }: { title: string; groups: PeriodOverview["accounts"] }) {
  return <section className={styles.panel} aria-label={title}>
    <div className={styles.sectionHead}><h2><WalletCards size={17} aria-hidden="true" />{title}</h2><span>前 3 名</span></div>
    {groups.length ? groups.map(({ currency, rows }) => <RankList key={currency} rows={rows} label={`${currency} ${title}`} format={(amount) => `${currency} ${amountLabel(amount)}`} />)
      : <p className="empty">暂无已报告的实扣</p>}
  </section>;
}

function CoverageDetails({ coverage }: { coverage: UsageCoverage }) {
  if (!coverage.gaps.length) return null;
  return <details className={styles.coverageDetails}>
    <summary>查看缺失和差额日期</summary>
    <ul>{coverage.gaps.map(({ id, name, issues }) => <li key={id}>
      <strong>{name}</strong>
      <dl>{issueKeys.map((key) => {
        const dates = issues[key];
        return dates?.length ? <div key={key}><dt>{coverageIssues[key]}（{dates.length} 天）</dt>
          <dd>{dates.map(shortDate).join("、")}</dd></div> : null;
      })}</dl>
    </li>)}</ul>
  </details>;
}

function ModelRanking({ report }: { report: PeriodOverview }) {
  const [metric, setMetric] = useState<UsageMetric>("actualCost");
  const [currencyChoice, setCurrencyChoice] = useState("");
  const { coverage, models, modelUsage } = report;
  const currencies = models.map(({ currency }) => currency);
  const currency = currencies.includes(currencyChoice) ? currencyChoice : currencies[0];
  const rows = (metric === "actualCost" ? models.find((group) => group.currency === currency)?.rows : modelUsage[metric]) ?? [];
  const title = `${usagePeriods[report.period]}模型排行`;
  const reconciled = coverage.reconciled[metric];
  return <section className={styles.panel} aria-label={title}>
    <div className={styles.sectionHead}><h2><Layers3 size={17} aria-hidden="true" />{title}</h2><span>前 3 名</span></div>
    <div className={styles.rankControls}>
      <div className="filters" role="group" aria-label="模型排行指标">{modelMetricKeys.map((key) =>
        <button key={key} type="button" className={`filter${metric === key ? " active" : ""}`} aria-pressed={metric === key} onClick={() => setMetric(key)}>{modelMetrics[key]}</button>)}</div>
      {metric === "actualCost" && currencies.length > 1 && <select className="analytics-input" aria-label="模型实扣币种" value={currency} onChange={(event) => setCurrencyChoice(event.target.value)}>
        {currencies.map((unit) => <option key={unit}>{unit}</option>)}
      </select>}
    </div>
    {rows.length ? <RankList rows={rows} label={`${title} · ${modelMetrics[metric]}`}
      format={metric === "actualCost" ? (amount) => `${currency} ${amountLabel(amount)}` : (amount) => count.format(amount)} />
      : <p className="empty">暂无已核对的模型{modelMetrics[metric]}</p>}
    <p className={styles.caption}>日记录 {coverage.reported}/{coverage.tracked} · 模型明细已核对 {coverage.verified}/{coverage.reported} · {modelMetrics[metric]}与日汇总一致 {reconciled}/{coverage.tracked} 个账户日</p>
    {reconciled < coverage.tracked && <p className={styles.caption}>排行仅汇总已核对明细中的已报告值，可能只覆盖部分用量或费用。</p>}
    <CoverageDetails coverage={coverage} />
  </section>;
}

function PreviousMonthCoverage({ month }: { month: UsageSummary["previousMonth"] }) {
  const { start, end, coverage } = month;
  return <section className={`${styles.panel} ${styles.billingCoverage}`} aria-label="上月计费数据检查">
    <div className={styles.sectionHead}><h2>上月计费数据检查</h2><span>{start} 至 {end}</span></div>
    <p className={styles.caption}>{coverage.complete ? "上月 Sub2API 日用量和模型实扣已对齐。比较套餐还需确认价格、模型、功能和额度。"
      : "上月 Sub2API 数据不足以比较计费方案。"}</p>
    <p className={styles.caption}>当前 Sub2API 账户 · 有日记录 {coverage.reported}/{coverage.slots} · 有实扣 {coverage.priced}/{coverage.slots} · 模型实扣与日汇总一致 {coverage.reconciled.actualCost}/{coverage.slots} 个账户日</p>
    <CoverageDetails coverage={coverage} />
  </section>;
}

function SpendLeaders({ report }: { report: PeriodOverview }) {
  if (!report.accounts.length && !report.models.length) return null;
  const leaders = [["实扣最高账户", report.accounts], ["实扣最高模型", report.models]] as const;
  return <dl className={styles.leaders}>
    {leaders.map(([label, groups]) => <div key={label}>
      <dt>{label}</dt>
      <dd>{groups.length ? groups.map(({ currency, rows }) => <span key={currency}>
        {report.costs.length > 1 && `${currency} · `}{rows[0].name}
      </span>) : "无数据"}</dd>
    </div>)}
  </dl>;
}

export function UsageOverview({ usage, resources }: { usage: UsageSummary; resources: ReactNode }) {
  const [period, setPeriod] = useState<UsagePeriod>("month");
  const report = usage.periods.find((item) => item.period === period)!;
  if (!usage.accountCount) return <div className={styles.dashboard}>
    <section className={styles.panel}><h2>还没有按量计费的账户</h2><p className={styles.caption}>接入 Sub2API 账户后可查看实扣、Tokens 和模型用量。</p>
      <Link className="text-link" href="/ai">管理账户 <ArrowUpRight size={14} /></Link></section><aside className={styles.resources}>{resources}</aside>
  </div>;
  return <div className={styles.dashboard}>
    <div className={styles.primary}>
      <section className={`${styles.panel} ${styles.hero}`} aria-label="用量与实扣">
        <div className={styles.sectionHead}><h2>{usagePeriods[period]}实扣</h2>
          <div className={styles.periods} role="group" aria-label="总览周期">{usage.periods.map((item) =>
            <button type="button" key={item.period} aria-pressed={period === item.period} onClick={() => setPeriod(item.period)}>{usagePeriods[item.period]}</button>)}
          </div>
        </div>
        <div className={styles.amounts}>{report.costs.length ? report.costs.map(([unit, amount]) => <strong key={unit}><small>{unit}</small> {amountLabel(amount)}</strong>) : <strong>无数据</strong>}</div>
        <dl className={styles.metrics}><div><dt>请求数</dt><dd>{report.requests === null ? "无数据" : report.requests.toLocaleString("zh-CN")}</dd></div>
          <div><dt>Tokens</dt><dd title={report.tokens?.toLocaleString("zh-CN")}>{report.tokens === null ? "无数据" : compact.format(report.tokens)}</dd></div></dl>
        <SpendLeaders report={report} />
        <p className={styles.caption}>{shortDate(report.start)}{report.end !== report.start && ` – ${shortDate(report.end)}`} · 北京时间 · {usage.accountCount} 个 Sub2API 账户{report.coverage.priced < report.coverage.tracked && " · 仅计已报告实扣"}</p>
      </section>
      <Trend key={period} report={report} />
    </div>
    <aside className={styles.resources}>{resources}</aside>
    <div className={styles.rankings}>
      <CostRanking title={`${usagePeriods[period]}账户排行`} groups={report.accounts} />
      <ModelRanking report={report} />
    </div>
    <PreviousMonthCoverage month={usage.previousMonth} />
  </div>;
}
