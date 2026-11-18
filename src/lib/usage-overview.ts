import { groupCosts, shiftUsageDate, sumReported, usageDates, usagePeriods, usageRange, type AnalyticsDay, type UsagePeriod } from "@/lib/usage-analytics";

export function summarizeUsage(today: string, accounts: { days: AnalyticsDay[] }[]) {
  const allDays = accounts.flatMap(({ days }) => days);
  const periods = (Object.keys(usagePeriods) as UsagePeriod[]).map((period) => {
    const { start } = usageRange(period, today, today);
    const days = allDays.filter((day) => day.date >= start && day.date <= today);
    return { period, costs: groupCosts(days), requests: sumReported(days.map((day) => day.requests)).value,
      tokens: sumReported(days.map((day) => day.tokens)).value,
      reported: days.filter(({ actualCost }) => actualCost !== null).length,
      possible: accounts.length * usageDates(start, today).length };
  });
  const trend = usageDates(shiftUsageDate(today, -6), today).map((date) => ({ date, costs: groupCosts(allDays.filter((day) => day.date === date)) }));
  const monthDays = allDays.filter((day) => day.date >= `${today.slice(0, 7)}-01` && day.date <= today);
  const modelTotals = new Map<string, Map<string, number>>();
  for (const day of monthDays) {
    if (!day.modelsCurrent) continue;
    for (const { model, currency, actualCost } of day.models) {
      if (!currency || actualCost === null) continue;
      let models = modelTotals.get(currency);
      if (!models) { models = new Map(); modelTotals.set(currency, models); }
      models.set(model, (models.get(model) ?? 0) + actualCost);
    }
  }
  const ranking = [...modelTotals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, models]) => ({ currency,
    models: [...models].sort(([a, aCost], [b, bCost]) => bCost - aCost || a.localeCompare(b)).slice(0, 3),
  }));
  return { accountCount: accounts.length, periods, trend, ranking, incompleteModels: monthDays.some((day) => !day.modelsCurrent || day.models.some((model) => model.actualCost === null)) };
}

export type UsageOverview = ReturnType<typeof summarizeUsage>;
