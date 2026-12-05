import { quotaIsStale, type QuotaReport } from "@/lib/codex-connector";
import { WeeklyQuotaReset } from "@/components/WeeklyQuotaReset";

const beijingTime = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short" });
export const formatQuotaTime = (value: string) => beijingTime.format(new Date(value));

export function CodexQuota({ report, now, showWeeklyReset = false }: { report: QuotaReport; now: number; showWeeklyReset?: boolean }) {
  const { quota, sampledAt } = report;
  const stale = quotaIsStale(sampledAt, now);
  const credits = quota.credits?.unlimited ? "无限额" : quota.credits?.balance ?? "未知";
  return <>
    <p className="resource-sub">{stale && "快照已过期 · "}上次采样 <time dateTime={sampledAt}>{formatQuotaTime(sampledAt)}</time>（北京时间）</p>
    <p className="resource-sub">套餐 {quota.plan === "plus" ? "Plus" : "未知"} · 用量积分 {stale ? "未知" : credits}</p>
    {!quota.limits.length && <p className="resource-sub">当前额度未知</p>}
    {quota.limits.map(({ id, primary, secondary }) => <div className="codex-quota-group" key={id}>
      {id !== "codex" && <p className="resource-sub">{id}</p>}
      <dl className="resource-metrics">
        {[primary, secondary].map((window, index) => {
          if (!window) return null;
          const used = quotaIsStale(sampledAt, now, window.resetAt) ? null : window.usedPercent;
          const duration = window.durationMinutes;
          const label = duration === 10_080 ? "7 天窗口" : duration && duration % 60 === 0 ? `${duration / 60} 小时窗口` : duration ? `${duration} 分钟窗口` : `窗口 ${index + 1}`;
          return <div key={index}><dt>{label}</dt><dd>{used === null ? "未知" : `剩余 ${Number((100 - used).toFixed(2))}%`}
             {showWeeklyReset && duration === 10_080
               ? <WeeklyQuotaReset resetAt={window.resetAt} remaining={used === null ? null : 100 - used} sampledAt={sampledAt} now={now} />
               : <div className="resource-sub">{window.resetAt ? `${formatQuotaTime(window.resetAt)} ${Date.parse(window.resetAt) <= now ? "已过重置时间" : "重置"}` : "重置时间未知"}</div>}
          </dd></div>;
        })}
      </dl>
    </div>)}
  </>;
}
