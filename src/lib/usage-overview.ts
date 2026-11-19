import { groupCosts, shiftUsageDate, sumReported, usageDates, usagePeriods, usageRange, type AnalyticsDay, type UsagePeriod } from "@/lib/usage-analytics";

interface OverviewAccount { id: number; name: string; days: AnalyticsDay[] }
export interface RankedCost { key: string; name: string; amount: number }

function rankCosts(rows: { key: string; name: string; currency: string | null; actualCost: number | null }[]) {
  const groups = new Map<string, Map<string, RankedCost>>();
  for (const { currency, actualCost, key, name } of rows) {
    if (!currency || actualCost === null) continue;
    const group = groups.get(currency) ?? new Map<string, RankedCost>();
    groups.set(currency, group);
    group.set(key, { key, name, amount: (group.get(key)?.amount ?? 0) + actualCost });
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([currency, group]) => ({ currency,
    rows: [...group.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name) || a.key.localeCompare(b.key)).slice(0, 3),
  }));
}

export function summarizeUsage(today: string, accounts: OverviewAccount[]) {
  const byDate = new Map<string, AnalyticsDay[]>();
  for (const account of accounts) for (const day of account.days) {
    const rows = byDate.get(day.date) ?? [];
    rows.push(day);
    byDate.set(day.date, rows);
  }
  const periods = (Object.keys(usagePeriods) as UsagePeriod[]).map((period) => {
    const { start, end } = usageRange(period, today, today);
    const dates = usageDates(start, end);
    const days = dates.flatMap((date) => byDate.get(date) ?? []);
    const accountCosts = accounts.flatMap(({ id, name, days: history }) => history
      .filter((day) => day.date >= start && day.date <= end)
      .map(({ currency, actualCost }) => ({ key: String(id), name, currency, actualCost })));
    const modelCosts = days.filter((day) => day.modelsCurrent).flatMap((day) => day.models.map(({ model, currency, actualCost }) => ({ key: model, name: model, currency, actualCost })));
    const chartDates = period === "day" ? usageDates(shiftUsageDate(today, -6), today) : dates;
    const trend = chartDates.map((date) => ({ date, costs: groupCosts(byDate.get(date) ?? []) }));
    return { period, start, end, costs: groupCosts(days), requests: sumReported(days.map((day) => day.requests)).value,
      tokens: sumReported(days.map((day) => day.tokens)).value, trend, accounts: rankCosts(accountCosts), models: rankCosts(modelCosts),
      reported: days.filter((day) => day.actualCost !== null && day.currency !== null).length, possible: accounts.length * dates.length,
      incompleteModels: days.some((day) => !day.modelsCurrent || day.models.some((model) => model.actualCost === null || !model.currency)),
    };
  });
  return { accountCount: accounts.length, periods };
}

export type UsageOverview = ReturnType<typeof summarizeUsage>;
export type PeriodOverview = UsageOverview["periods"][number];
