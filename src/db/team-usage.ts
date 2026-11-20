import { getDb } from "@/db/client";

export interface TeamUsageSummary {
  username: string;
  requests: number | null;
  requestDays: number;
  tokens: number | null;
  tokenDays: number;
  costs: { currency: string; amount: number; days: number }[];
}

export function readTeamUsage(username: string, start: string, end: string): TeamUsageSummary {
  const database = getDb();
  const totals = database.prepare(`
    SELECT SUM(requests) AS requests,
      COUNT(DISTINCT CASE WHEN requests IS NOT NULL THEN usage_date END) AS request_days,
      SUM(total_tokens) AS tokens,
      COUNT(DISTINCT CASE WHEN total_tokens IS NOT NULL THEN usage_date END) AS token_days
    FROM usage_daily_sub2api WHERE usage_date BETWEEN ? AND ?
  `).get(start, end) as { requests: number | null; request_days: number; tokens: number | null; token_days: number };
  const costs = database.prepare(`
    SELECT currency, SUM(actual_cost) AS amount, COUNT(DISTINCT usage_date) AS days
    FROM usage_daily_sub2api
    WHERE usage_date BETWEEN ? AND ? AND actual_cost IS NOT NULL AND currency IS NOT NULL
    GROUP BY currency ORDER BY currency
  `).all(start, end);

  return {
    username,
    requests: totals.requests == null ? null : Number(totals.requests),
    requestDays: Number(totals.request_days),
    tokens: totals.tokens == null ? null : Number(totals.tokens),
    tokenDays: Number(totals.token_days),
    costs: costs.map((row) => ({ currency: String(row.currency), amount: Number(row.amount), days: Number(row.days) })),
  };
}
