import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { listAccounts, listSubscriptions, listTaskItems } from "@/db/repositories";
import { readAnalyticsDays } from "@/db/usage-analytics";
import { todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE, shiftUsageDate, usageRange } from "@/lib/usage-analytics";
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
  const start = [usageRange("month", analyticsToday, analyticsToday).start, shiftUsageDate(analyticsToday, -6)].sort()[0];
  const usage = summarizeUsage(analyticsToday, accounts.filter((account) => account.adapter === "sub2api").map(({ id, name }) => ({ id, name, days: readAnalyticsDays(id, start, analyticsToday) })));
  return NextResponse.json({ today, timezone: process.env.AIW_TIMEZONE || "Asia/Shanghai", accounts, subscriptions: listSubscriptions(), tasks, usage });
});
