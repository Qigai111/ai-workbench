import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { listAccounts, listSubscriptions } from "@/db/repositories";
import { readMonthBill } from "@/db/finance";
import { readCodexConnectors } from "@/db/identity";
import { codexConnectorEnabled } from "@/lib/codex-connector";
import { workspaceId } from "@/lib/workspace";
import { listAnalyticsAccounts, readAnalyticsDays } from "@/db/usage-analytics";
import { dateInTimezone, todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE } from "@/lib/usage-analytics";
import { previousCalendarMonth } from "@/lib/usage-coverage";
import { summarizeUsage } from "@/lib/usage-overview";

export const GET = withWorkspace(() => {
  const today = todayInTimezone();
  const accounts = listAccounts();
  const analyticsToday = todayInTimezone(ANALYTICS_TIMEZONE);
  const start = previousCalendarMonth(analyticsToday).start;
  const firstDates = new Map(listAnalyticsAccounts().map(({ id, firstDate }) => [id, firstDate]));
  const usage = summarizeUsage(analyticsToday, accounts.filter((account) => account.adapter === "sub2api").map(({ id, name, createdAt }) => ({
    id, name, createdDate: dateInTimezone(new Date(createdAt), ANALYTICS_TIMEZONE), firstDate: firstDates.get(id),
    days: readAnalyticsDays(id, start, analyticsToday),
  })));
  return NextResponse.json({ today, timezone: process.env.AIW_TIMEZONE || "Asia/Shanghai", accounts, subscriptions: listSubscriptions(),
    personalCodex: codexConnectorEnabled() ? { report: readCodexConnectors(workspaceId()).find(({ mode }) => mode === "local")?.report ?? null } : null,
    usage, bill: readMonthBill(analyticsToday.slice(0, 7), analyticsToday) });
});
