"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { apiRequest, ClientPage } from "@/components/ClientPage";
import { useAccountRefresh } from "@/components/useAccountRefresh";
import { SUB2API_MONEY_SCALE } from "@/lib/sub2api";
import { groupCosts, stepUsagePeriod, sumReported, usageDates, usagePeriods, type AnalyticsAccount, type AnalyticsDay, type UsageMetric, type UsagePeriod } from "@/lib/usage-analytics";

interface UsageResponse {
  accounts: AnalyticsAccount[];
  accountId: number | null;
  today: string;
  start: string;
  end: string;
  days: AnalyticsDay[];
}

const metrics = { tokens: "Tokens", requests: "请求数", actualCost: "实扣" } as const;
const counts = new Intl.NumberFormat("zh-CN");
const money = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 8 });
const compact = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 });
const entries = <K extends string, V>(obj: Record<K, V>) => Object.entries(obj) as [K, V][];
const dateLabel = (date: string) => date.slice(5).replace("-", "/");
const countLabel = (value: number | null) => value === null ? "无数据" : counts.format(value);
const costLabel = (value: number, currency: string) => `${currency} ${money.format(value / SUB2API_MONEY_SCALE)}`;

function useUsageReport(url: string) {
  const active = useRef<AbortController | null>(null);
  const [report, setReport] = useState<{ url: string; data: UsageResponse } | null>(null);
  const [error, setError] = useState<{ url: string; message: string } | null>(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    try {
      const data = await apiRequest<UsageResponse>(url, { signal: request.signal, cache: "no-store" });
      if (!request.signal.aborted) { setReport({ url, data }); setError(null); }
    } catch (cause) {
      if (!request.signal.aborted) setError({ url, message: cause instanceof Error ? cause.message : "读取用量失败" });
    }
  }, [url]);
  useEffect(() => {
    const start = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => { window.clearTimeout(start); window.clearInterval(timer); active.current?.abort(); };
  }, [refresh]);
  return { data: report?.url === url ? report.data : null, meta: report?.data, error: error?.url === url ? error.message : "", refresh };
}

function UsageTrend({ dates, days, metric, currency, selected, onSelect }: {
  dates: string[]; days: AnalyticsDay[]; metric: UsageMetric; currency: string; selected: string | null; onSelect: (date: string) => void;
}) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const values = dates.map((date) => {
    const day = byDate.get(date);
    return !day || (metric === "actualCost" && day.currency !== currency) ? null : day[metric];
  });
  const max = Math.max(0, ...values.map((value) => value ?? 0));
  const min = Math.min(0, ...values.map((value) => value ?? 0));
  const span = max - min || 1;
  const axis = (value: number) => {
    const scaled = metric === "actualCost" ? value / SUB2API_MONEY_SCALE : value;
    return scaled !== 0 && Math.abs(scaled) < 1 ? money.format(scaled) : compact.format(scaled);
  };
  return <div className="analytics-chart" role="group" aria-label={`${metrics[metric]}每日趋势`}>
    <div className="analytics-axis" aria-hidden="true"><span>{axis(max)}</span><span>{axis(min)}</span></div>
    <div className="analytics-plot" style={{ "--day-count": dates.length, "--zero": `${100 * -min / span}%` } as CSSProperties}>
      {dates.map((date, index) => {
        const value = values[index];
        const peak = value !== null && (max > 0 ? value === max : min < 0 && value === min);
        const label = `${date} · ${value === null ? "无数据" : metric === "actualCost" ? costLabel(value, currency) : countLabel(value)}${peak ? " · 峰值" : ""}`;
        return <button type="button" key={date} title={label} aria-label={label} aria-pressed={selected === date}
          className={`analytics-day${peak ? " peak" : ""}${dates.length > 14 && index % 7 !== 0 ? " sparse-label" : ""}`} onClick={() => onSelect(date)}>
          <span className="analytics-bar-area" aria-hidden="true">{value !== null && <span className="analytics-bar" style={{ bottom: `${100 * (Math.min(0, value) - min) / span}%`, height: `${100 * Math.abs(value) / span}%` }} />}</span>
          <span className="analytics-day-label" aria-hidden="true">{dateLabel(date)}</span>
        </button>;
      })}
    </div>
  </div>;
}

function Models({ days, metric, currency, selected, clear }: {
  days: AnalyticsDay[]; metric: UsageMetric; currency: string; selected: string | null; clear: () => void;
}) {
  const relevant = selected ? days.filter(({ date }) => date === selected) : days;
  const groups = new Map<string, AnalyticsDay["models"]>();
  const current = relevant.filter((day) => day.modelsCurrent);
  for (const day of current) for (const model of day.models) {
    if (!groups.has(model.model)) groups.set(model.model, []);
    groups.get(model.model)!.push(model);
  }
  const rows = [...groups].map(([model, items]) => {
    const sum = (field: Exclude<keyof AnalyticsDay["models"][number], "model" | "currency">) => {
      const total = sumReported(items.map((item) => item[field]));
      return total.reported === items.length ? total.value : null;
    };
    const costs = groupCosts(items);
    return { model, requests: sum("requests"), tokens: sum("tokens"), costs, actualCost: costs.find(([unit]) => unit === currency)?.[1] ?? null,
      inputTokens: sum("inputTokens"), outputTokens: sum("outputTokens"), cacheCreationTokens: sum("cacheCreationTokens"), cacheReadTokens: sum("cacheReadTokens") };
  }).sort((a, b) => (b[metric] ?? -Infinity) - (a[metric] ?? -Infinity) || a.model.localeCompare(b.model));

  return <section className="analytics-section" aria-labelledby="models-heading">
    <div className="analytics-heading"><div><h2 id="models-heading">{selected ? `${selected} 模型明细` : "周期模型排行"}</h2>
      {current.length < relevant.length && <p>已核对 {current.length} / {relevant.length} 个有记录日期的模型明细</p>}
    </div>{selected && <button className="button small" onClick={clear}>返回周期排行</button>}</div>
    {rows.length ? <div className="table-wrap" role="region" aria-label="模型用量表" tabIndex={0}>
      <table className="analytics-models"><thead><tr><th scope="col">模型</th><th scope="col">请求数</th><th scope="col">Tokens</th><th scope="col">实扣</th>
        {selected && <><th scope="col">输入</th><th scope="col">输出</th><th scope="col">缓存写入</th><th scope="col">缓存读取</th></>}
      </tr></thead><tbody>{rows.map((row) => <tr key={row.model}><th scope="row">{row.model}</th><td>{countLabel(row.requests)}</td><td>{countLabel(row.tokens)}</td>
        <td>{row.costs.length ? row.costs.map(([unit, value]) => <div key={unit}>{costLabel(value, unit)}</div>) : "无数据"}</td>
        {selected && <><td>{countLabel(row.inputTokens)}</td><td>{countLabel(row.outputTokens)}</td><td>{countLabel(row.cacheCreationTokens)}</td><td>{countLabel(row.cacheReadTokens)}</td></>}
      </tr>)}</tbody></table>
    </div> : <div className="empty">{current.length ? "没有模型调用记录" : "无模型明细"}</div>}
  </section>;
}

export default function UsageAnalyticsPage() {
  const [period, setPeriod] = useState<UsagePeriod>("week");
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState("");
  const [metric, setMetric] = useState<UsageMetric>("tokens");
  const [currencyChoice, setCurrencyChoice] = useState("");
  const [selection, setSelection] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const query = new URLSearchParams({ period });
  if (accountId) query.set("account", accountId);
  if (date) query.set("date", date);
  const { data, meta, error, refresh } = useUsageReport(`/api/usage-analytics?${query}`);
  const refreshLatest = useRef(refresh);
  useEffect(() => { refreshLatest.current = refresh; }, [refresh]);
  const { refreshAccount, refreshing } = useAccountRefresh(() => refreshLatest.current(), setMessage);
  const account = meta?.accounts.find((item) => item.id === (accountId ? Number(accountId) : meta.accountId));
  const today = meta?.today;
  const dates = data ? usageDates(data.start, data.end) : [];
  const costs = groupCosts(data?.days ?? []);
  const currency = costs.some(([unit]) => unit === currencyChoice) ? currencyChoice : costs[0]?.[0] ?? "";
  const selected = selection && dates.includes(selection) ? selection : null;
  const selectedDay = data?.days.find(({ date }) => date === selected);
  const selectedCost = selectedDay?.actualCost != null && selectedDay.currency ? costLabel(selectedDay.actualCost, selectedDay.currency) : "实扣无数据";
  const previous = data && stepUsagePeriod(period, data.start, -1);
  const next = data && stepUsagePeriod(period, data.start, 1);
  const navigate = (target: string) => { setDate(target === today ? "" : target); setSelection(null); };
  const syncing = account && refreshing.has(account.id);

  return <ClientPage>
    <div className="topbar analytics-topbar"><div><Link className="text-link" href="/ai"><ArrowLeft size={14} aria-hidden="true" />AI 资源</Link><h1>用量分析</h1></div>
      <button className="button" disabled={!account?.canRefresh || syncing} onClick={() => account && void refreshAccount(account)}>
        <RefreshCw size={15} aria-hidden="true" className={syncing ? "sync-spinner" : undefined} />{syncing ? "同步中" : "刷新用量"}
      </button>
    </div>
    <div className="analytics-controls">
      <div className="analytics-control-group">
        <select className="analytics-input" aria-label="用量账户" value={account?.id ?? ""} disabled={!meta?.accounts.length} onChange={(event) => { setAccountId(event.target.value); setSelection(null); }}>
          {!meta?.accounts.length && <option value="">{meta ? "暂无 Sub2API 账户" : "读取账户…"}</option>}
          {meta?.accounts.map((item) => <option key={item.id} value={item.id}>{item.name}{item.archived ? "（已归档）" : ""}</option>)}
        </select>
        <div className="filters" role="group" aria-label="统计周期">{entries(usagePeriods).map(([key, label]) => <button key={key} type="button" className={`filter${period === key ? " active" : ""}`} aria-pressed={period === key}
          onClick={() => { setPeriod(key); navigate(""); }}>{label}</button>)}</div>
      </div>
      <div className="analytics-control-group analytics-navigation">
        <button className="icon-button" title="上一周期" aria-label="上一周期" disabled={!previous || !data || data.start <= (account?.firstDate ?? "2000-01-01")}
          onClick={() => previous && navigate(account?.firstDate && previous < account.firstDate ? account.firstDate : previous)}><ChevronLeft size={17} /></button>
        <input className="analytics-input" type="date" aria-label="选择历史日期" min={account?.firstDate ?? "2000-01-01"} max={today} value={date || today || ""} disabled={!today}
          onChange={(event) => { if (event.currentTarget.validity.valid && event.target.value) navigate(event.target.value); }} />
        <button className="icon-button" title="下一周期" aria-label="下一周期" disabled={!next || !today || next > today} onClick={() => next && navigate(next)}><ChevronRight size={17} /></button>
      </div>
    </div>
    {error && <div className="notice page-error" role="alert">{error}</div>}
    {!data ? !error && <div className="empty" role="status">正在读取用量…</div> : <>
      <div className="analytics-context"><span>{data.start}{data.end !== data.start && ` 至 ${data.end}`} · 北京时间</span><span>有记录：{data.days.length} / {dates.length} 天</span></div>
      <dl className="analytics-summary">
        {entries(metrics).map(([key, label]) => {
          const total = sumReported(data.days.map((day) => day[key]));
          return <div key={key}><dt>{label}</dt><dd>{key === "actualCost" ? (costs.length ? costs.map(([unit, value]) => <span className="analytics-cost" key={unit}>{costLabel(value, unit)}</span>) : "无数据") : countLabel(total.value)}</dd>
            <small>已报告 {total.reported} / {dates.length} 天</small></div>;
        })}
      </dl>
      <div className="analytics-content">
        <section className="analytics-section" aria-labelledby="trend-heading">
          <div className="analytics-heading"><h2 id="trend-heading">每日趋势</h2><div className="analytics-control-group">
            <div className="filters" role="group" aria-label="趋势指标">{entries(metrics).map(([key, label]) => <button key={key} className={`filter${metric === key ? " active" : ""}`} aria-pressed={metric === key} onClick={() => setMetric(key)}>{label}</button>)}</div>
            {metric === "actualCost" && (costs.length > 1 ? <select className="analytics-input" aria-label="实扣币种" value={currency} onChange={(event) => setCurrencyChoice(event.target.value)}>{costs.map(([unit]) => <option key={unit}>{unit}</option>)}</select> : currency && <span className="secondary-text">{currency}</span>)}
          </div></div>
          <UsageTrend dates={dates} days={data.days} metric={metric} currency={currency} selected={selected} onSelect={(day) => setSelection(selected === day ? null : day)} />
          <div className="analytics-chart-footer">
            {dates.length > 14 && <select className="analytics-input analytics-day-select" aria-label="查看单日模型" value={selected ?? ""} onChange={(event) => setSelection(event.target.value || null)}>
              <option value="">整个周期</option>
              {dates.map((day) => <option key={day} value={day}>{dateLabel(day)}{data.days.some(({ date }) => date === day) ? "" : " · 无数据"}</option>)}
            </select>}
            <div className="analytics-chart-foot" aria-live="polite">{selectedDay
              ? `${selected} · ${countLabel(selectedDay.requests)} 请求 · ${countLabel(selectedDay.tokens)} Tokens · ${selectedCost}`
              : selected ? `${selected} · 无数据` : "空白日期无数据"}</div>
          </div>
        </section>
        <Models days={data.days} metric={metric} currency={currency} selected={selected} clear={() => setSelection(null)} />
      </div>
    </>}
    <p className="analytics-note">数据来源：Sub2API · 自然周从周一开始 · 不含 GLM Coding Plan 额度快照</p>
    {message && <button className="toast" role="status" onClick={() => setMessage("")}>{message}</button>}
  </ClientPage>;
}
