import { NextResponse } from "next/server";
import { listWorkspaceUsers, sessionUser } from "@/db/identity";
import { readTeamUsage } from "@/db/team-usage";
import { requestToken } from "@/lib/auth";
import { inWorkspace } from "@/lib/workspace";
import { ANALYTICS_TIMEZONE, usagePeriods, usageRange, type UsagePeriod } from "@/lib/usage-analytics";
import { todayInTimezone } from "@/lib/time";

export async function GET(request: Request) {
  const user = sessionUser(requestToken(request));
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const requested = new URL(request.url).searchParams.get("period");
  const period = requested ?? "month";
  if (!Object.hasOwn(usagePeriods, period)) {
    return NextResponse.json({ error: "统计周期无效" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const today = todayInTimezone(ANALYTICS_TIMEZONE);
  const { start, end } = usageRange(period as UsagePeriod, today, today);
  const summaries = listWorkspaceUsers().map(({ id, username }) => inWorkspace(id, () => readTeamUsage(username, start, end)));

  return NextResponse.json({ today, timezone: ANALYTICS_TIMEZONE, period, start, end, users: summaries },
    { headers: { "Cache-Control": "private, no-store" } });
}
