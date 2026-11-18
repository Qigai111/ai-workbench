import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/validation";
import { getAccount, queueSyncRequest } from "@/db/repositories";

export const POST = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const id = Number((await params).id);
    if (!getAccount(id)) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
    const requestId = queueSyncRequest(id);
    return NextResponse.json({ requestId, status: "queued" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "刷新失败" }, { status: 400 });
  }
});
