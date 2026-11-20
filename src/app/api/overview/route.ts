import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { listAccounts, listSubscriptions, listTaskItems } from "@/db/repositories";
import { listAnalyticsAccounts, readAnalyticsDays } from "@/db/usage-analytics";
import { dateInTimezone, todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE } from "@/lib/usage-analytics";
import { previousCalendarMonth } from "@/lib/usage-coverage";
import { summarizeUsage } from "@/lib/usage-overview";

function addDays(date: string, amount: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export const GET = withWorkspace(() => {
  const today = todayInTimezone();
  const tasks = listTaskItems(today, addDays(today, 6));
  const accounts = listAccounts();
  const analyticsToday = todayInTimezone(ANALYTICS_TIMEZONE);
  const start = previousCalendarMonth(analyticsToday).start;
  const firstDates = new Map(listAnalyticsAccounts().map(({ id, firstDate }) => [id, firstDate]));
  const usage = summarizeUsage(analyticsToday, accounts.filter((account) => account.adapter === "sub2api").map(({ id, name, createdAt }) => ({
    id, name, createdDate: dateInTimezone(new Date(createdAt), ANALYTICS_TIMEZONE), firstDate: firstDates.get(id),
    days: readAnalyticsDays(id, start, analyticsToday),
  })));
  return NextResponse.json({ today, timezone: process.env.AIW_TIMEZONE || "Asia/Shanghai", accounts, subscriptions: listSubscriptions(), tasks, usage });
});
