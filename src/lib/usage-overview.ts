import { groupCosts, shiftUsageDate, sumReported, usageDates, usagePeriods, usageRange, type AnalyticsDay, type UsagePeriod } from "@/lib/usage-analytics";
import { previousCalendarMonth, summarizeCoverage, type OverviewAccount } from "@/lib/usage-coverage";

export interface RankedAmount { key: string; name: string; amount: number }
const rankByAmount = (a: RankedAmount, b: RankedAmount) => b.amount - a.amount || a.name.localeCompare(b.name) || a.key.localeCompare(b.key);

function rankModelUsage(rows: AnalyticsDay["models"], metric: "requests" | "tokens") {
  const totals = new Map<string, RankedAmount>();
  for (const row of rows) {
    const amount = row[metric];
    if (amount === null) continue;
    totals.set(row.model, { key: row.model, name: row.model, amount: (totals.get(row.model)?.amount ?? 0) + amount });
  }
  return [...totals.values()].sort(rankByAmount).slice(0, 3);
}

function rankCosts(rows: { key: string; name: string; currency: string | null; actualCost: number | null }[]) {
  const groups = new Map<string, Map<string, RankedAmount>>();
  for (const { currency, actualCost, key, name } of rows) {
    if (!currency || actualCost === null) continue;
    const group = groups.get(currency) ?? new Map<string, RankedAmount>();
    groups.set(currency, group);
    group.set(key, { key, name, amount: (group.get(key)?.amount ?? 0) + actualCost });
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([currency, group]) => ({ currency,
    rows: [...group.values()].sort(rankByAmount).slice(0, 3),
  }));
}

export type OverviewGeminiDay = AnalyticsDay & { equivalentCostUsd?: number };

export function summarizeUsage(
  today: string,
  accounts: OverviewAccount[],
  geminiDays: OverviewGeminiDay[] = [],
  codexDays: AnalyticsDay[] = [],
) {
  const byDate = new Map<string, AnalyticsDay[]>();
  for (const account of accounts) for (const day of account.days) {
    const rows = byDate.get(day.date) ?? [];
    rows.push(day);
    byDate.set(day.date, rows);
  }
  const geminiByDate = new Map<string, OverviewGeminiDay>();
  for (const day of geminiDays) geminiByDate.set(day.date, day);
  const codexByDate = new Map<string, AnalyticsDay>();
  for (const day of codexDays) codexByDate.set(day.date, day);

  const periods = (Object.keys(usagePeriods) as UsagePeriod[]).map((period) => {
    const { start, end } = usageRange(period, today, today);
    const dates = usageDates(start, end);
    const days = dates.flatMap((date) => byDate.get(date) ?? []);
    const gemDays = dates.map((date) => geminiByDate.get(date)).filter((d): d is OverviewGeminiDay => Boolean(d));
    const gemRequests = gemDays.reduce((sum, d) => sum + (d.requests ?? 0), 0);
    const gemTokens = gemDays.reduce((sum, d) => sum + (d.tokens ?? 0), 0);
    const gemCostUsd = Math.round(gemDays.reduce((sum, d) => sum + (d.equivalentCostUsd ?? 0), 0) * 10000) / 10000;
    const gemini = gemDays.length > 0 && (gemRequests > 0 || gemTokens > 0)
      ? { requests: gemRequests, tokens: gemTokens, costUsd: gemCostUsd }
      : null;

    const cdxDays = dates.map((date) => codexByDate.get(date)).filter((d): d is AnalyticsDay => Boolean(d));
    const cdxRequests = cdxDays.reduce((sum, d) => sum + (d.requests ?? 0), 0);
    const cdxTokens = cdxDays.reduce((sum, d) => sum + (d.tokens ?? 0), 0);
    const codex = cdxDays.length > 0 && (cdxRequests > 0 || cdxTokens > 0)
      ? { requests: cdxRequests, tokens: cdxTokens }
      : null;

    const accountCosts = accounts.flatMap(({ id, name, days: history }) => history
      .filter((day) => day.date >= start && day.date <= end)
      .map(({ currency, actualCost }) => ({ key: String(id), name, currency, actualCost })));
    const checkedDays = days.filter((day) => day.modelsCurrent);
    const modelRows = [
      ...checkedDays.flatMap((day) => day.models),
      ...gemDays.flatMap((day) => day.models),
      ...cdxDays.flatMap((day) => day.models),
    ];
    const modelCosts = checkedDays.flatMap((day) => day.models.filter(({ currency }) => currency === day.currency)
      .map(({ model, currency, actualCost }) => ({ key: model, name: model, currency, actualCost })));
    const chartDates = period === "day" ? usageDates(shiftUsageDate(today, -6), today) : dates;
    const trend = chartDates.map((date) => ({ date, costs: groupCosts(byDate.get(date) ?? []) }));
    const coverage = summarizeCoverage(accounts, start, end);
    const apiRequests = sumReported(days.map((day) => day.requests)).value;
    const apiTokens = sumReported(days.map((day) => day.tokens)).value;
    const requests = apiRequests === null && !gemini && !codex
      ? null
      : (apiRequests ?? 0) + (gemini?.requests ?? 0) + (codex?.requests ?? 0);
    const tokens = apiTokens === null && !gemini && !codex
      ? null
      : (apiTokens ?? 0) + (gemini?.tokens ?? 0) + (codex?.tokens ?? 0);
    return {
      period, start, end, costs: groupCosts(days), requests, tokens, gemini, codex,
      trend, accounts: rankCosts(accountCosts), models: rankCosts(modelCosts),
      modelUsage: { requests: rankModelUsage(modelRows, "requests"), tokens: rankModelUsage(modelRows, "tokens") }, coverage,
    };
  });
  const previousMonth = previousCalendarMonth(today);
  return {
    accountCount: accounts.length,
    hasGemini: geminiDays.length > 0,
    hasCodex: codexDays.length > 0,
    periods,
    previousMonth: { ...previousMonth, coverage: summarizeCoverage(accounts, previousMonth.start, previousMonth.end) },
  };
}

export type UsageOverview = ReturnType<typeof summarizeUsage>;
export type PeriodOverview = UsageOverview["periods"][number];
