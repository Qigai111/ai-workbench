import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { listAccounts, listSubscriptions } from "@/db/repositories";
import { readMonthBill } from "@/db/finance";
import { readCodexConnectors } from "@/db/identity";
import { listNewsItems } from "@/db/news";
import { readHomeSharedQuotas } from "@/db/shared-quota";
import { codexConnectorEnabled } from "@/lib/codex-connector";
import { workspaceId } from "@/lib/workspace";
import { listOverviewUsageAccounts, readAnalyticsDays } from "@/db/usage-analytics";
import { dateInTimezone, todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE } from "@/lib/usage-analytics";
import { previousCalendarMonth } from "@/lib/usage-coverage";
import { summarizeUsage } from "@/lib/usage-overview";

export const GET = withWorkspace(() => {
  const today = todayInTimezone();
  const accounts = listAccounts();
  const analyticsToday = todayInTimezone(ANALYTICS_TIMEZONE);
  const start = previousCalendarMonth(analyticsToday).start;
  const usageAccounts = listOverviewUsageAccounts(start, analyticsToday);
  const usage = summarizeUsage(analyticsToday, usageAccounts.map(({ id, name, adapter, createdAt, archivedAt, firstDate }) => ({
    id,
    name,
    createdDate: dateInTimezone(new Date(createdAt), ANALYTICS_TIMEZONE),
    archivedDate: archivedAt ? dateInTimezone(new Date(archivedAt), ANALYTICS_TIMEZONE) : null,
    active: adapter === "sub2api",
    firstDate,
    days: readAnalyticsDays(id, start, analyticsToday),
  })));
  return NextResponse.json({ today, timezone: process.env.AIW_TIMEZONE || "Asia/Shanghai", accounts, subscriptions: listSubscriptions(),
    personalCodex: codexConnectorEnabled() ? { report: readCodexConnectors(workspaceId()).find(({ mode }) => mode === "local")?.report ?? null } : null,
    sharedQuotas: readHomeSharedQuotas(workspaceId()),
    latestNews: listNewsItems({ limit: 3 }).map(({ id, sourceName, category, title, titleZh, url, publishedAt, aiSummary, rawExcerpt }) => ({
      id, sourceName, category, title, titleZh, url, publishedAt, summary: aiSummary || rawExcerpt.slice(0, 110),
    })),
    usage, bill: readMonthBill(analyticsToday.slice(0, 7), analyticsToday) });
});
