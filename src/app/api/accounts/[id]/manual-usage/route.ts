import { NextResponse } from "next/server";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { saveManualAccountUsage } from "@/db/repositories";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { z } from "zod";

const schema = z.object({
  consumedQuota: z.number().int().nonnegative().nullable(),
  balanceQuota: z.number().int().nonnegative().nullable(),
  remainingQuota: z.number().int().nonnegative().nullable(),
}).refine((input) => input.consumedQuota !== null || input.balanceQuota !== null || input.remainingQuota !== null, "至少填写一项额度");

export const POST = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const input = schema.parse(await readAuthBody(request, 4096));
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const accountId = Number((await params).id);
    saveManualAccountUsage(accountId, input);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "请填写有效的非负整数额度") }, { status: 400 });
  }
});
