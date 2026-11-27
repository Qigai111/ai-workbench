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
  let partialRequests = false, partialTokens = false;
  const reportedDays = new Map<number, Set<string>>();
  const apiByCurrency = new Map<string, { amount: number | null; days: Set<string>; missing: number }>();
  for (const row of database.prepare(`SELECT account_id, usage_date, currency, actual_cost, requests, total_tokens FROM usage_daily_sub2api
    WHERE usage_date BETWEEN ? AND ?`).iterate(start, end)) {
    const date = String(row.usage_date);
    const id = Number(row.account_id);
    const reported = reportedDays.get(id) ?? new Set<string>();
    reported.add(date);
    reportedDays.set(id, reported);
    if (row.requests === null) partialRequests = true;
    if (row.total_tokens === null) partialTokens = true;
    if (included.get(id)?.has(date)) continue;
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
  const accounts = database.prepare(`SELECT id, date(archived_at, '+8 hours') AS archived_on FROM accounts
    WHERE adapter = 'sub2api' AND date(created_at, '+8 hours') <= ?
      AND (archived_at IS NULL OR date(archived_at, '+8 hours') >= ?)`)
    .all(end, start);
  let missingApiDay = false;
  for (const account of accounts) {
    const id = Number(account.id);
    for (const date of dates) {
      if (account.archived_on && date > String(account.archived_on)) continue;
      if (reportedDays.get(id)?.has(date)) continue;
      partialRequests = true;
      partialTokens = true;
      if (!included.get(id)?.has(date)) missingApiDay = true;
    }
  }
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
      isPartial: missingApiDay || unpricedApiRows > 0 || apiMissingRows > 0 || unpricedSubscriptions > 0 || unknownPlanCurrency > 0,
    };
  });
  return {
    unpricedApiRows,
    partialRequests: partialRequests || Number(totals.request_days) < periodDays,
    partialTokens: partialTokens || Number(totals.token_days) < periodDays,
    ...(unknownPlanCurrency ? { unknownPlanCurrency } : {}),
    requests: totals.requests == null ? null : Number(totals.requests),
    requestDays: Number(totals.request_days),
    tokens: totals.tokens == null ? null : Number(totals.tokens),
    tokenDays: Number(totals.token_days),
    costs,
  };
}
