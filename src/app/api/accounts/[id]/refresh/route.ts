import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { getAccount, queueOrReuseSyncRequest } from "@/db/repositories";

export const POST = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const id = Number((await params).id);
    const account = getAccount(id);
    if (!account) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
    if (account.adapter === "manual" || account.kind !== "relay") {
      return NextResponse.json({ error: "手动账户不支持自动刷新" }, { status: 400 });
    }
    const { requestId, status } = queueOrReuseSyncRequest(id);
    return NextResponse.json({ requestId, status });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "刷新失败") }, { status: 400 });
  }
});
