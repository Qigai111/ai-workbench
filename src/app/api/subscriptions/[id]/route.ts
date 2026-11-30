import { NextResponse } from "next/server";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { archiveSubscription, updateSubscription } from "@/db/repositories";
import { assertSameOrigin, formatClientError, SameOriginError, subscriptionPatchSchema } from "@/lib/validation";

export const PATCH = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const input = subscriptionPatchSchema.parse(await readAuthBody(request, 16_384));
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const subscription = updateSubscription(Number((await params).id), input);
    return subscription ? NextResponse.json({ subscription }) : NextResponse.json({ error: "订阅不存在" }, { status: 404 });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "请检查订阅更新参数") }, { status: 400 });
  }
});

export const DELETE = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    archiveSubscription(Number((await params).id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "归档失败") }, { status: 400 });
  }
});
