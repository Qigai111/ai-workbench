import { getDb } from "@/db/client";
import { readSubscriptionCosts } from "@/db/finance";
import { currencyCode, type CostRow } from "@/lib/finance";
import type { TeamUsageSummary } from "@/lib/team-spend";
import { usageDates } from "@/lib/usage-analytics";

function groupPlans(rows: CostRow[]) {
  const groups = new Map<string, { amount: number | null; subscriptionCount: number; unpricedSubscriptions: number }>();
  for (const row of rows) {
    if (!row.currency) continue;
    const group = groups.get(row.currency) ?? { amount: null, subscriptionCount: 0, unpricedSubscriptions: 0 };
    if (row.amount !== null) {
      group.amount = (group.amount ?? 0) + row.amount;
      group.subscriptionCount++;
    }
    if (row.gap) group.unpricedSubscriptions++;
    groups.set(row.currency, group);
  }
  return groups;
}

export function readTeamUsage(start: string, end: string, periodDays: number): TeamUsageSummary {
  const database = getDb();
  const totals = database.prepare(`
    SELECT SUM(requests) AS requests,
      COUNT(DISTINCT CASE WHEN requests IS NOT NULL THEN usage_date END) AS request_days,
      SUM(total_tokens) AS tokens,
      COUNT(DISTINCT CASE WHEN total_tokens IS NOT NULL THEN usage_date END) AS token_days
    FROM usage_daily_sub2api WHERE usage_date BETWEEN ? AND ?
  `).get(start, end)!;
  const { rows: planRows, included } = readSubscriptionCosts(start, end);
  const unknownPlanCurrency = planRows.filter((row) => row.currency === null).length;
  let unpricedApiRows = 0;
  const apiByCurrency = new Map<string, { amount: number | null; days: Set<string>; missing: number }>();
  for (const row of database.prepare(`SELECT account_id, usage_date, currency, actual_cost FROM usage_daily_sub2api
    WHERE usage_date BETWEEN ? AND ?`).iterate(start, end)) {
    const date = String(row.usage_date);
    if (included.get(Number(row.account_id))?.has(date)) continue;
    const currency = currencyCode(row.currency as string | null);
    if (!currency) {
      unpricedApiRows++;
      continue;
    }
    const group = apiByCurrency.get(currency) ?? { amount: null, days: new Set<string>(), missing: 0 };
    if (row.actual_cost === null) group.missing++;
    else {
      group.amount = (group.amount ?? 0) + Number(row.actual_cost);
      group.days.add(date);
    }
    apiByCurrency.set(currency, group);
  }
  const dates = usageDates(start, end);
  const hasSeparateApi = database.prepare(`SELECT id, date(archived_at, '+8 hours') AS archived_on FROM accounts
    WHERE adapter = 'sub2api' AND date(created_at, '+8 hours') <= ?
      AND (archived_at IS NULL OR date(archived_at, '+8 hours') >= ?)`)
    .all(end, start).some((account) => dates.some((date) =>
      (!account.archived_on || date <= String(account.archived_on)) && !included.get(Number(account.id))?.has(date)));
  const plansByCurrency = groupPlans(planRows);
  const dailyByCurrency = groupPlans(readSubscriptionCosts(end, end).rows);
  const currencies = new Set([...apiByCurrency.keys(), ...plansByCurrency.keys()]);
  const costs = [...currencies].sort().map((currency) => {
    const api = apiByCurrency.get(currency);
    const plan = plansByCurrency.get(currency);
    const apiCost = api?.amount ?? null;
    const apiDays = api?.days.size ?? 0;
    const apiMissingRows = api?.missing ?? 0;
    const subscriptionCost = plan?.amount ?? null;
    const unpricedSubscriptions = plan?.unpricedSubscriptions ?? 0;
    return {
      currency, apiCost, apiDays, apiMissingRows, subscriptionCost, unpricedSubscriptions,
      subscriptionDailyAverage: dailyByCurrency.get(currency)?.amount ?? null,
      subscriptionCount: plan?.subscriptionCount ?? 0,
      knownTotal: apiCost === null && subscriptionCost === null ? null : (apiCost ?? 0) + (subscriptionCost ?? 0),
      isPartial: unpricedApiRows > 0 || apiMissingRows > 0 || (hasSeparateApi && apiDays < periodDays) || unpricedSubscriptions > 0 || unknownPlanCurrency > 0,
    };
  });
  return {
    unpricedApiRows,
    ...(unknownPlanCurrency ? { unknownPlanCurrency } : {}),
    requests: totals.requests == null ? null : Number(totals.requests),
    requestDays: Number(totals.request_days),
    tokens: totals.tokens == null ? null : Number(totals.tokens),
    tokenDays: Number(totals.token_days),
    costs,
  };
}
