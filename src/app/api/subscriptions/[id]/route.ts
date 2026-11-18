import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { archiveSubscription, updateSubscription } from "@/db/repositories";
import { assertSameOrigin, subscriptionPatchSchema } from "@/lib/validation";

export const PATCH = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const input = subscriptionPatchSchema.parse(await request.json());
    const subscription = updateSubscription(Number((await params).id), input);
    return subscription ? NextResponse.json({ subscription }) : NextResponse.json({ error: "订阅不存在" }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});

export const DELETE = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    archiveSubscription(Number((await params).id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "删除失败" }, { status: 400 });
  }
});
