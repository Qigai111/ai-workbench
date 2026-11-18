import { listAnalyticsAccounts, readAnalyticsDays } from "@/db/usage-analytics";
import { withWorkspace } from "@/lib/auth";
import { todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE, usagePeriods, usageRange, type UsagePeriod } from "@/lib/usage-analytics";
import { isCalendarDate } from "@/lib/validation";

export const GET = withWorkspace((request) => {
  const params = new URL(request.url).searchParams;
  const today = todayInTimezone(ANALYTICS_TIMEZONE);
  const date = params.get("date") ?? today;
  const period = params.get("period") ?? "month";
  const account = params.get("account");
  if (!isCalendarDate(date) || date < "2000-01-01" || date > today || !Object.hasOwn(usagePeriods, period)
    || (account !== null && (!/^\d+$/.test(account) || !Number.isSafeInteger(Number(account))))) {
    return Response.json({ error: "账户或日期范围无效" }, { status: 400 });
  }
  const accounts = listAnalyticsAccounts();
  const accountId = account === null ? accounts[0]?.id ?? null : Number(account);
  if (accountId !== null && !accounts.some(({ id }) => id === accountId)) return Response.json({ error: "找不到用量账户" }, { status: 404 });
  const { start, end } = usageRange(period as UsagePeriod, date, today);
  const days = accountId === null ? [] : readAnalyticsDays(accountId, start, end);
  return Response.json({ accounts, accountId, today, start, end, days }, { headers: { "Cache-Control": "no-store" } });
});
