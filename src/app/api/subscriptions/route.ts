import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { createSubscription, listSubscriptions } from "@/db/repositories";
import { assertSameOrigin, subscriptionSchema } from "@/lib/validation";

export const GET = withWorkspace(() => {
  return NextResponse.json({ subscriptions: listSubscriptions() });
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
