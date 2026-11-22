import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { createSubscription, listSubscriptions } from "@/db/repositories";
import { assertSameOrigin, subscriptionSchema } from "@/lib/validation";
import { readMonthBill } from "@/db/finance";
import { todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE } from "@/lib/usage-analytics";

export const GET = withWorkspace((request) => {
  if (new URL(request.url).searchParams.get("summary") !== "1") return NextResponse.json({ subscriptions: listSubscriptions() });
  const today = todayInTimezone(ANALYTICS_TIMEZONE);
  const bill = readMonthBill(today.slice(0, 7), today);
  return NextResponse.json({ subscriptions: listSubscriptions(true), today,
    costs: bill.currencies.filter(({ subscriptions }) => subscriptions !== null).map(({ currency, subscriptions }) => ({ currency, amount: subscriptions })),
    incomplete: bill.rows.some((row) => row.kind === "subscription" && row.gap),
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
