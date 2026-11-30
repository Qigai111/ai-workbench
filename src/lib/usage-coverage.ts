import { shiftUsageDate, usageDates, usageRange, type AnalyticsDay, type UsageMetric } from "@/lib/usage-analytics";

export interface OverviewAccount {
  id: number;
  name: string;
  createdDate: string;
  archivedDate?: string | null;
  active?: boolean;
  firstDate?: string | null;
  days: AnalyticsDay[];
}

export function previousCalendarMonth(today: string) {
  const lastDay = shiftUsageDate(`${today.slice(0, 7)}-01`, -1);
  return usageRange("month", lastDay, lastDay);
}

export const coverageIssues = {
  beforeTracking: "未接入且无历史记录",
  missingDay: "缺少账户日记录",
  missingCost: "账户缺少实扣或币种",
  unverifiedModels: "缺少已核对的模型明细",
  requests: "模型请求数缺失或与账户汇总不符",
  tokens: "模型 Tokens 缺失或与账户汇总不符",
  actualCost: "模型实扣缺失或与账户汇总不符",
} as const;

function reconciles(day: AnalyticsDay, metric: UsageMetric) {
  const total = day[metric];
  if (total === null || (metric === "actualCost" && !day.currency)) return false;
  let sum = 0n;
  for (const model of day.models) {
    const value = model[metric];
    if (value === null || (metric === "actualCost" && model.currency !== day.currency)) return false;
    sum += BigInt(value);
  }
  return sum === BigInt(total);
}

export function summarizeCoverage(accounts: OverviewAccount[], start: string, end: string) {
  const dates = usageDates(start, end);
  let slots = 0, tracked = 0, reported = 0, priced = 0, verified = 0;
  const reconciled = { requests: 0, tokens: 0, actualCost: 0 };
  const gaps = accounts.flatMap(({ id, name, createdDate, archivedDate, active = true, firstDate, days }) => {
    const byDate = new Map(days.map((day) => [day.date, day]));
    // Accounts switched away from Sub2API only contribute to periods where they still have historical rows.
    if (!active && !dates.some((date) => byDate.has(date))) return [];
    // Backfilled rows can predate account creation in the workbench.
    const trackedFrom = days.reduce((earliest, day) => day.date < earliest ? day.date : earliest,
      firstDate && firstDate < createdDate ? firstDate : createdDate);
    const issues: Partial<Record<keyof typeof coverageIssues, string[]>> = {};
    const mark = (issue: keyof typeof coverageIssues, date: string) => (issues[issue] ??= []).push(date);
    for (const date of dates) {
      const day = byDate.get(date);
      if (archivedDate && date > archivedDate && !day) continue;
      slots++;
      if (date < trackedFrom) {
        mark("beforeTracking", date);
        continue;
      }
      tracked++;
      if (!day) {
        mark("missingDay", date);
        continue;
      }
      reported++;
      if (day.actualCost === null || !day.currency) mark("missingCost", date);
      else priced++;
      if (!day.modelsCurrent) {
        mark("unverifiedModels", date);
        continue;
      }
      verified++;
      for (const metric of ["requests", "tokens", "actualCost"] as const) {
        if (reconciles(day, metric)) reconciled[metric]++;
        // A missing account amount is already shown separately above.
        else if (metric !== "actualCost" || (day.actualCost !== null && day.currency)) mark(metric, date);
      }
    }
    return Object.keys(issues).length ? [{ id, name, issues }] : [];
  });
  return { slots, tracked, reported, priced, verified, reconciled, gaps, complete: slots > 0 && !gaps.length };
}

export type UsageCoverage = ReturnType<typeof summarizeCoverage>;
