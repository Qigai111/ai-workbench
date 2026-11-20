"use client";

import { useState } from "react";
import { ClientPage, useApi } from "@/components/ClientPage";
import { SUB2API_MONEY_SCALE } from "@/lib/sub2api";
import { usagePeriods, type UsagePeriod } from "@/lib/usage-analytics";
import styles from "./team.module.css";

interface TeamUser {
  username: string;
  requests: number | null;
  requestDays: number;
  tokens: number | null;
  tokenDays: number;
  costs: { currency: string; amount: number; days: number }[];
}

interface TeamReport {
  today: string;
  start: string;
  end: string;
  users: TeamUser[];
}

const count = new Intl.NumberFormat("zh-CN");
const compact = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 8 });
const entries = <K extends string, V>(value: Record<K, V>) => Object.entries(value) as [K, V][];

function Rankings({ users, metric, currency }: { users: TeamUser[]; metric: "requests" | "tokens" | "actualCost"; currency: string }) {
  const ranked = users.map((user) => ({
    username: user.username,
    amount: metric === "requests" ? user.requests : metric === "tokens" ? user.tokens : user.costs.find((item) => item.currency === currency)?.amount ?? null,
    days: metric === "requests" ? user.requestDays : metric === "tokens" ? user.tokenDays : user.costs.find((item) => item.currency === currency)?.days ?? 0,
  })).sort((left, right) => left.amount === null ? (right.amount === null ? left.username.localeCompare(right.username) : 1)
    : right.amount === null ? -1 : right.amount - left.amount || left.username.localeCompare(right.username));

  if (!ranked.length) return <p className="empty">暂无已开通用户</p>;
  if (ranked.every((item) => item.amount === null)) return <p className="empty">本周期暂无已报告的 Sub2API 用量</p>;
  const maximum = Math.max(1, ...ranked.map(({ amount }) => amount ?? 0));
  return <ol className={styles.ranks}>{ranked.map(({ username, amount, days }) => (
    <li key={username}>
      <div className={styles.row}><strong>{username}</strong><span>{amount === null ? "无数据" : metric === "requests" ? count.format(amount) : metric === "tokens" ? compact.format(amount) : `${currency} ${money.format(amount / SUB2API_MONEY_SCALE)}`}</span></div>
      <div className={styles.track} aria-hidden="true"><i style={{ width: `${amount === null ? 0 : Math.max(0, amount) / maximum * 100}%` }} /></div>
      {amount !== null && <p className={styles.detail}>已报告 {days} 天{metric === "actualCost" ? "实扣" : metric === "requests" ? "请求" : "Tokens"}数据</p>}
    </li>
  ))}</ol>;
}

export default function TeamPage() {
  const [period, setPeriod] = useState<UsagePeriod>("month");
  const [metric, setMetric] = useState<"requests" | "tokens" | "actualCost">("requests");
  const { data, error } = useApi<TeamReport>(`/api/team-usage?period=${period}`, { today: "", start: "", end: "", users: [] });
  const currencies = [...new Set(data.users.flatMap((user) => user.costs.map(({ currency }) => currency)))].sort();
  const [currencyChoice, setCurrencyChoice] = useState("");
  const currency = currencies.includes(currencyChoice) ? currencyChoice : currencies[0] ?? "";

  return <ClientPage>
    <div className="topbar"><div><h1>团队 AI 排行</h1><p className="topbar-copy">按成员比较已报告的请求数、Tokens 和实扣。</p></div></div>
    <div className="toolbar team-toolbar">
      <div className="filters" role="group" aria-label="排行周期">{entries(usagePeriods).map(([key, label]) => <button key={key} type="button" className={`filter${period === key ? " active" : ""}`} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>)}</div>
      <div className="filters" role="group" aria-label="排行指标">{([["requests", "请求数"], ["tokens", "Tokens"], ["actualCost", "实扣"]] as const).map(([key, label]) => <button key={key} type="button" className={`filter${metric === key ? " active" : ""}`} aria-pressed={metric === key} onClick={() => setMetric(key)}>{label}</button>)}</div>
    </div>
    {error && <div className="notice page-error" role="alert">{error}</div>}
    <section className={styles.panel} aria-labelledby="team-ranks-heading">
      <div className="panel-header"><div><h2 id="team-ranks-heading">{usagePeriods[period]}{metric === "requests" ? "请求数" : metric === "tokens" ? "Tokens 用量" : `${currency || "各币种"} 实扣`}排行</h2>
        {data.start && <p>{data.start}{data.end !== data.start && ` 至 ${data.end}`} · 北京时间</p>}</div>
        {metric === "actualCost" && currencies.length > 1 && <div className={styles.currency}><label htmlFor="team-currency">实扣币种</label><select id="team-currency" className="analytics-input" value={currency} onChange={(event) => setCurrencyChoice(event.target.value)}>{currencies.map((unit) => <option key={unit}>{unit}</option>)}</select></div>}
        {metric === "actualCost" && currencies.length === 1 && <span className={styles.currencyInline}>{currency}</span>}
      </div>
      {data.start && <Rankings users={data.users} metric={metric} currency={currency} />}
      {!data.start && !error && <p className="empty" role="status">正在读取用量…</p>}
    </section>
    <p className={styles.note}>仅统计各用户 Sub2API 日用量记录；实扣按币种分别展示。尚未报告的数据保持未知，ChatGPT 等套餐额度不折算为花费。</p>
  </ClientPage>;
}
