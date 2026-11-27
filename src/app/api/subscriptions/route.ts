import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { createSubscription, listSubscriptions, subscriptionCatalog } from "@/db/repositories";
import { assertSameOrigin, subscriptionSchema } from "@/lib/validation";
import { readSubscriptionCosts } from "@/db/finance";
import { todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE } from "@/lib/usage-analytics";

export const GET = withWorkspace((request) => {
  if (new URL(request.url).searchParams.get("summary") !== "1") return NextResponse.json({ subscriptions: listSubscriptions() });
  const today = todayInTimezone(ANALYTICS_TIMEZONE);
  const { rows } = readSubscriptionCosts(`${today.slice(0, 7)}-01`, today);
  const totals = new Map<string, number>();
  for (const { amount, currency } of rows) {
    if (currency && amount !== null) totals.set(currency, (totals.get(currency) ?? 0) + amount);
  }
  return NextResponse.json({ ...subscriptionCatalog(), today,
    costs: [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount })),
    incomplete: rows.some((row) => row.gap),
  });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const input = subscriptionSchema.parse(await request.json());
    return NextResponse.json({ subscription: createSubscription({ ...input, accountId: input.accountId ?? null, renewDate: input.renewDate ?? null }) }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});
