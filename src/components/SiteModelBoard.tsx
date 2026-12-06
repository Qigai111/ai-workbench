"use client";

import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Activity, ChevronDown, Search } from "lucide-react";
import { AvatarDisplay } from "@/components/AvatarDisplay";
import { useApi } from "@/components/ClientPage";
import {
  describeDelta,
  siteMetricPrevious,
  siteMetricValue,
  type SiteModelMetric,
  type SiteModelRow,
  type SiteModelUsageReport,
} from "@/lib/site-model-usage";
import { usagePeriods, type UsagePeriod } from "@/lib/usage-analytics";
import { formatUsageCount, formatUsageCost } from "@/lib/usage-format";
import styles from "@/app/(workbench)/discover/discover.module.css";

const METRICS: { key: SiteModelMetric; label: string }[] = [
  { key: "requests", label: "请求数" },
  { key: "tokens", label: "Tokens" },
  { key: "actualCost", label: "API 实扣" },
];

const emptyReport: SiteModelUsageReport = {
  period: "week",
  start: "",
  end: "",
  previousStart: "",
  previousEnd: "",
  dates: [],
  rows: [],
  users: [],
  partialModelDays: 0,
};

function formatMetric(value: number, metric: SiteModelMetric, currency: string): string {
  if (metric === "actualCost") return currency ? `${currency} ${formatUsageCost(value)}` : "—";
  const count = formatUsageCount(value);
  return metric === "requests" ? `${count} 次` : `${count} Tokens`;
}

function formatShare(value: number, total: number): string {
  if (total <= 0) return "—";
  const percent = (value / total) * 100;
  return percent >= 10 ? `${percent.toFixed(0)}%` : `${percent.toFixed(1)}%`;
}

function DailyTrend({ row, metric, currency }: {
  row: SiteModelRow;
  metric: SiteModelMetric;
  currency: string;
}) {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const [hover, setHover] = useState<{ index: number; left: number; top: number } | null>(null);
  const values = row.daily.map((point) => siteMetricValue(point, metric, currency));
  const max = values.length ? Math.max(...values) : 0;
  const span = max > 0 ? max : 1;
  if (values.length < 2) return null;
  const points = values.map((value, index) =>
    `${((index / (values.length - 1)) * 100).toFixed(2)},${(30 - (value / span) * 26).toFixed(2)}`);
  const ratio = (value: number) => 30 - (value / span) * 26;

  function handleMove(event: React.PointerEvent<HTMLSpanElement>) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const progress = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const index = Math.round(progress * (values.length - 1));
    const left = rect.left + (index / (values.length - 1)) * rect.width;
    const top = rect.top + (ratio(values[index]!) / 32) * rect.height;
    setHover({ index, left: Math.min(Math.max(left, 64), window.innerWidth - 64), top });
  }

  const active = hover ? row.daily[hover.index] : null;
  const activeValue = hover ? values[hover.index] : null;

  return (
    <span
      ref={wrapRef}
      className={styles.modelTrendWrap}
      onPointerMove={handleMove}
      onPointerLeave={() => setHover(null)}
    >
      <svg className={styles.modelTrend} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <polygon points={`0,32 ${points.join(" ")} 100,32`} />
        <polyline points={points.join(" ")} />
      </svg>
      {hover && active && activeValue !== null && (
        <>
          <span className={styles.modelTrendGuide} style={{ left: `${(hover.index / (values.length - 1)) * 100}%` }} />
          <span
            className={styles.modelTrendDot}
            style={{ left: `${(hover.index / (values.length - 1)) * 100}%`, top: `${(ratio(activeValue) / 32) * 100}%` }}
          />
          {createPortal(
            <span className={styles.modelTrendTip} style={{ left: hover.left, top: hover.top }} role="tooltip">
              <span className={styles.modelTrendTipDate}>{active.date.slice(5)}</span>
              <span className={styles.modelTrendTipValue}>{formatMetric(activeValue, metric, currency)}</span>
            </span>,
            document.body,
          )}
        </>
      )}
    </span>
  );
}

function DeltaBadge({ current, previous }: { current: number; previous: number | null }) {
  const delta = describeDelta(current, previous);
  if (delta.kind === "unavailable") return <span className={styles.modelDelta}>—</span>;
  if (delta.kind === "flat") return <span className={styles.modelDelta}>0%</span>;
  if (delta.kind === "new") return <span className={`${styles.modelDelta} ${styles.modelDeltaNew}`}>NEW</span>;
  if (Math.abs(delta.value) < 0.05) return <span className={styles.modelDelta}>0%</span>;
  const up = delta.value > 0;
  return (
    <span className={`${styles.modelDelta} ${up ? styles.modelDeltaUp : styles.modelDeltaDown}`}>
      {up ? "+" : "−"}
      {Math.abs(delta.value).toFixed(1)}%
    </span>
  );
}

function MemberList({ row, report, metric, currency }: {
  row: SiteModelRow;
  report: SiteModelUsageReport;
  metric: SiteModelMetric;
  currency: string;
}) {
  const profiles = useMemo(() => new Map(report.users.map((user) => [user.id, user])), [report.users]);
  const total = siteMetricValue(row, metric, currency);
  const members = [...row.members]
    .sort((a, b) => siteMetricValue(b, metric, currency) - siteMetricValue(a, metric, currency) || a.userId - b.userId)
    .slice(0, 5);
  if (members.length === 0) return <div className={styles.modelMembers}><span className={styles.modelMembersHead}>暂无可展示的成员明细</span></div>;
  return (
    <div className={styles.modelMembers}>
      <span className={styles.modelMembersHead}>Top 使用成员</span>
      {members.map((member, index) => {
        const profile = profiles.get(member.userId);
        const value = siteMetricValue(member, metric, currency);
        return (
          <div className={styles.modelMemberRow} key={member.userId}>
            <span className={styles.modelMemberRank}>{index + 1}</span>
            <AvatarDisplay userId={member.userId} avatarData={profile?.avatarData} size="small" />
            <span className={styles.modelMemberName}>{profile?.label ?? `成员 ${member.userId}`}</span>
            <span className={styles.modelMemberValue}>{formatMetric(value, metric, currency)}</span>
            <span className={styles.modelMemberShare}>{formatShare(value, total)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function SiteModelBoard() {
  const [period, setPeriod] = useState<UsagePeriod>("week");
  const [metric, setMetric] = useState<SiteModelMetric>("requests");
  const [currency, setCurrency] = useState("CNY");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data, error, loading } = useApi<SiteModelUsageReport>(
    `/api/discover/model-usage?period=${period}`,
    emptyReport,
  );

  const currencies = useMemo(() => {
    const set = new Set<string>();
    for (const row of data.rows) for (const code of Object.keys(row.costs)) set.add(code);
    return [...set].sort((a, b) => (a === "CNY" ? -1 : b === "CNY" ? 1 : a.localeCompare(b)));
  }, [data.rows]);

  const activeCurrency = currencies.includes(currency) ? currency : currencies[0] ?? "";
  const activeMetric: SiteModelMetric = metric === "actualCost" && currencies.length === 0 ? "requests" : metric;

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let filtered = needle ? data.rows.filter((row) => row.model.toLowerCase().includes(needle)) : data.rows;
    if (activeMetric === "actualCost") {
      filtered = filtered.filter((row) => siteMetricValue(row, "actualCost", activeCurrency) > 0);
    }
    return [...filtered].sort((a, b) =>
      siteMetricValue(b, activeMetric, activeCurrency) - siteMetricValue(a, activeMetric, activeCurrency)
      || a.model.localeCompare(b.model));
  }, [data.rows, query, activeMetric, activeCurrency]);

  const maxValue = rows.length ? siteMetricValue(rows[0]!, activeMetric, activeCurrency) : 0;
  const totalValue = rows.reduce((sum, row) => sum + siteMetricValue(row, activeMetric, activeCurrency), 0);
  const listRows = rows;

  return (
    <section className={styles.modelBoard} aria-label="本站模型调用榜">
      <div className={styles.modelBoardHead}>
        <div>
          <h2><Activity size={17} aria-hidden="true" />本站模型调用榜</h2>
          <p className="secondary-text">
            汇总全体成员在中转站、Codex 与 Gemini 上的模型调用。GLM 目前没有模型级明细，本期未纳入。
          </p>
        </div>
        {data.start && <span className="tag">{data.start} ~ {data.end}</span>}
      </div>

      <div className={styles.modelControls}>
        <div className="filters" role="group" aria-label="统计周期">
          {(Object.keys(usagePeriods) as UsagePeriod[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`filter${period === key ? " active" : ""}`}
              aria-pressed={period === key}
              onClick={() => { setPeriod(key); setExpanded(null); }}
            >
              {usagePeriods[key]}
            </button>
          ))}
        </div>
        <div className="filters" role="group" aria-label="排行指标">
          {METRICS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={`filter${activeMetric === key ? " active" : ""}`}
              aria-pressed={activeMetric === key}
              disabled={key === "actualCost" && currencies.length === 0}
              onClick={() => setMetric(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {activeMetric === "actualCost" && currencies.length > 1 && (
          <select className="analytics-input" aria-label="实扣币种" value={activeCurrency} onChange={(event) => setCurrency(event.target.value)}>
            {currencies.map((code) => <option key={code}>{code}</option>)}
          </select>
        )}
        <label className="library-search" style={{ maxWidth: 260, marginLeft: "auto" }}>
          <Search size={15} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索模型名称" />
        </label>
      </div>

      {activeMetric === "actualCost" && (
        <p className="secondary-text" style={{ margin: 0 }}>
          仅显示 {activeCurrency || "所选币种"}有实扣记录的模型；Gemini 等按美元计费的模型请切换币种查看。
        </p>
      )}

      {error && <p className="notice" role="alert" style={{ margin: 0 }}>{error}</p>}

      {loading && rows.length === 0 ? (
        <p className="empty">正在统计本站模型调用…</p>
      ) : rows.length === 0 ? (
        <p className="empty">
          {activeMetric === "actualCost"
            ? `本周期暂无 ${activeCurrency || "该币种"} 实扣记录，可切换币种或指标`
            : "本周期暂无模型调用数据"}
        </p>
      ) : (
        <>
          <div className={styles.modelList}>
            <div className={styles.modelListHead} aria-hidden="true">
              <span>#</span>
              <span>模型</span>
              <span>近 7 天</span>
              <span>占比</span>
              <span>环比</span>
              <span>用量</span>
              <span />
            </div>
            <ol className={styles.modelRows} role="list">
              {listRows.map((row, index) => {
                const rank = index + 1;
                const value = siteMetricValue(row, activeMetric, activeCurrency);
                const open = expanded === row.key;
                return (
                  <li className={styles.modelItem} key={row.key}>
                    <button
                      type="button"
                      className={styles.modelRow}
                      aria-expanded={open}
                      aria-controls={`model-members-${rank}`}
                      onClick={() => setExpanded(open ? null : row.key)}
                    >
                      <span className={styles.modelRank}>{rank}</span>
                      <span className={styles.modelNameWrap}>
                        <span className={styles.modelName}>{row.model}</span>
                        <span className={styles.modelSub}>{row.userCount} 人在用</span>
                      </span>
                      <DailyTrend row={row} metric={activeMetric} currency={activeCurrency} />
                      <span className={styles.modelShare}>{formatShare(value, totalValue)}</span>
                      <DeltaBadge current={value} previous={siteMetricPrevious(row, activeMetric, activeCurrency)} />
                      <span className={styles.modelValueWrap}>
                        <span className={styles.modelValue}>{formatMetric(value, activeMetric, activeCurrency)}</span>
                        <span className={styles.modelBar}>
                          <span style={{ width: `${maxValue > 0 ? Math.max(1, (value / maxValue) * 100) : 0}%` }} />
                        </span>
                      </span>
                      <ChevronDown size={16} className={`${styles.modelChevron}${open ? ` ${styles.modelChevronOpen}` : ""}`} aria-hidden="true" />
                    </button>
                    {open && (
                      <div id={`model-members-${rank}`}>
                        <MemberList row={row} report={data} metric={activeMetric} currency={activeCurrency} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      )}

      {data.partialModelDays > 0 && (
        <p className="secondary-text" style={{ margin: 0 }}>
          有 {data.partialModelDays} 天的中转站模型明细尚未同步，相关模型的实际用量可能偏低。
        </p>
      )}
    </section>
  );
}
