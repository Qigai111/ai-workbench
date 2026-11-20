import { getDb } from "@/db/client";
import type { Subscription } from "@/lib/types";
import { accrueSubscriptionCosts, type TeamUsageSummary } from "@/lib/team-spend";

export function readTeamUsage(start: string, end: string, periodDays: number, subscriptions: Subscription[]): TeamUsageSummary {
  const database = getDb();
  const totals = database.prepare(`
    SELECT SUM(requests) AS requests,
      COUNT(DISTINCT CASE WHEN requests IS NOT NULL THEN usage_date END) AS request_days,
      SUM(total_tokens) AS tokens,
      COUNT(DISTINCT CASE WHEN total_tokens IS NOT NULL THEN usage_date END) AS token_days,
      COUNT(CASE WHEN currency IS NULL THEN 1 END) AS unpriced_api_rows
    FROM usage_daily_sub2api WHERE usage_date BETWEEN ? AND ?
  `).get(start, end)!;
  const apiCosts = database.prepare(`
    SELECT UPPER(currency) AS currency, SUM(actual_cost) AS amount,
      COUNT(DISTINCT CASE WHEN actual_cost IS NOT NULL THEN usage_date END) AS days,
      COUNT(CASE WHEN actual_cost IS NULL THEN 1 END) AS missing_rows
    FROM usage_daily_sub2api
    WHERE usage_date BETWEEN ? AND ? AND currency IS NOT NULL
    GROUP BY UPPER(currency)
  `).all(start, end);
  const hasApi = Boolean(database.prepare(`
    SELECT 1 FROM accounts WHERE adapter = 'sub2api' AND (archived_at IS NULL OR archived_at >= ?) LIMIT 1
  `).get(start));
  const unpricedApiRows = Number(totals.unpriced_api_rows);
  const apiByCurrency = new Map(apiCosts.map((row) => [String(row.currency), row]));
  const plansByCurrency = new Map(accrueSubscriptionCosts(subscriptions, start, end).map((cost) => [cost.currency, cost]));
  const dailyByCurrency = new Map(accrueSubscriptionCosts(subscriptions, end, end).map((cost) => [cost.currency, cost]));
  const currencies = new Set([...apiByCurrency.keys(), ...plansByCurrency.keys()]);
  const costs = [...currencies].sort().map((currency) => {
    const api = apiByCurrency.get(currency);
    const plan = plansByCurrency.get(currency);
    const apiCost = api?.amount == null ? null : Number(api.amount);
    const apiDays = Number(api?.days ?? 0);
    const apiMissingRows = Number(api?.missing_rows ?? 0);
    const subscriptionCost = plan?.amount ?? null;
    const unpricedSubscriptions = plan?.unpricedSubscriptions ?? 0;
    return {
      currency, apiCost, apiDays, apiMissingRows, subscriptionCost, unpricedSubscriptions,
      subscriptionDailyAverage: dailyByCurrency.get(currency)?.amount ?? null,
      subscriptionCount: plan?.subscriptionCount ?? 0,
      knownTotal: apiCost === null && subscriptionCost === null ? null : (apiCost ?? 0) + (subscriptionCost ?? 0),
      isPartial: unpricedApiRows > 0 || apiMissingRows > 0 || (hasApi && apiDays < periodDays) || unpricedSubscriptions > 0,
    };
  });
  return {
    unpricedApiRows,
    requests: totals.requests == null ? null : Number(totals.requests),
    requestDays: Number(totals.request_days),
    tokens: totals.tokens == null ? null : Number(totals.tokens),
    tokenDays: Number(totals.token_days),
    costs,
  };
}
