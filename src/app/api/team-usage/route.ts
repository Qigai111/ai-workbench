import { NextResponse } from "next/server";
import { hasWorkspaceDb } from "@/db/client";
import { listWorkspaceUsers, sessionUser } from "@/db/identity";
import { readTeamGeminiUsageByUser } from "@/db/shared-quota";
import { readTeamUsage } from "@/db/team-usage";
import { requestToken } from "@/lib/auth";
import { inWorkspace } from "@/lib/workspace";
import { ANALYTICS_TIMEZONE, usageDates, usagePeriods, usageRange, type UsagePeriod } from "@/lib/usage-analytics";
import { todayInTimezone } from "@/lib/time";
import { isCalendarDate } from "@/lib/validation";
import type { TeamReport, TeamUsageSummary } from "@/lib/team-spend";

const emptySummary: TeamUsageSummary = {
  unpricedApiRows: 0,
  partialRequests: false,
  partialTokens: false,
  requests: null,
  requestDays: 0,
  tokens: null,
  tokenDays: 0,
  costs: [],
};

export async function GET(request: Request) {
  const user = sessionUser(requestToken(request));
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const params = new URL(request.url).searchParams;
  const period = params.get("period") ?? "day";
  if (!Object.hasOwn(usagePeriods, period)) {
    return NextResponse.json({ error: "统计周期无效" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const today = todayInTimezone(ANALYTICS_TIMEZONE);
  const date = params.get("date") ?? today;
  if (!isCalendarDate(date) || date < "1000-01-01" || date > today) {
    return NextResponse.json({ error: "统计日期无效" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const { start, end } = usageRange(period as UsagePeriod, date, today);
  const periodDays = usageDates(start, end).length;
  const geminiByUser = readTeamGeminiUsageByUser(start, end);
  const users = listWorkspaceUsers().map(({ id, teamAlias }) => inWorkspace(id, () => {
    const base = hasWorkspaceDb() ? readTeamUsage(start, end) : emptySummary;
    const gem = geminiByUser.get(id) ?? null;
    const mergedRequests = base.requests === null && !gem ? null : (base.requests ?? 0) + (gem?.requests ?? 0);
    const mergedTokens = base.tokens === null && !gem ? null : (base.tokens ?? 0) + (gem?.tokens ?? 0);
    return {
      label: teamAlias || `成员 ${String(id).padStart(2, "0")}`,
      ...base,
      ...(gem ? { apiRequests: base.requests, apiTokens: base.tokens, gemini: gem } : {}),
      requests: mergedRequests,
      tokens: mergedTokens,
      requestDays: Math.max(base.requestDays, gem?.activeDays ?? 0),
      tokenDays: Math.max(base.tokenDays, gem?.activeDays ?? 0),
    };
  }));

  const coverage = new Map<string, boolean>();
  for (const { costs } of users) for (const cost of costs) {
    coverage.set(cost.currency, cost.knownTotal !== null || (coverage.get(cost.currency) ?? false));
  }
  const currencies = [...coverage]
    .sort(([a, pricedA], [b, pricedB]) => {
      if (a === "CNY" && b !== "CNY") return -1;
      if (b === "CNY" && a !== "CNY") return 1;
      return Number(pricedB) - Number(pricedA) || a.localeCompare(b);
    })
    .map(([currency]) => currency);
  const report: TeamReport = { today, timezone: ANALYTICS_TIMEZONE, period: period as UsagePeriod, start, end, periodDays, currencies, users };
  return NextResponse.json(report, { headers: { "Cache-Control": "private, no-store" } });
}
