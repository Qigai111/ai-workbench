import { quotaIsStale } from "@/lib/codex-connector";
import { formatResetCountdown } from "@/lib/time";

const soonMs = 24 * 60 * 60 * 1000;
const highRemainingPercent = 50;
const resetTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function WeeklyQuotaReset({ resetAt, remaining, sampledAt, now }: {
  resetAt: string | null;
  remaining: number | null;
  sampledAt: string | null;
  now: number;
}) {
  const timestamp = resetAt ? Date.parse(resetAt) : NaN;
  if (!resetAt || !Number.isFinite(timestamp)) return <span className="plan-row-foot">重置时间未知</span>;

  const untilReset = timestamp - now;
  const needsUse = untilReset > 0 && untilReset <= soonMs && remaining !== null && remaining >= highRemainingPercent
    && sampledAt && Number.isFinite(Date.parse(sampledAt)) && !quotaIsStale(sampledAt, now);

  return <div className="weekly-quota-reset">
    <time dateTime={resetAt}>{resetTime.format(timestamp)} 重置（北京时间）</time>
    <span>{untilReset <= 0 ? "已到重置时间，等待同步" : formatResetCountdown(resetAt, now)}</span>
    {needsUse && <strong className="tag warn">需要开蹬</strong>}
  </div>;
}
