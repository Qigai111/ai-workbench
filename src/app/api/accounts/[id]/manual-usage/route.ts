import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { saveManualAccountUsage } from "@/db/repositories";
import { assertSameOrigin } from "@/lib/validation";
import { z } from "zod";

const schema = z.object({
  consumedQuota: z.number().int().nonnegative().nullable(),
  balanceQuota: z.number().int().nonnegative().nullable(),
  remainingQuota: z.number().int().nonnegative().nullable(),
}).refine((input) => input.consumedQuota !== null || input.balanceQuota !== null || input.remainingQuota !== null, "至少填写一项额度");

export const POST = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const input = schema.parse(await request.json());
    const accountId = Number((await params).id);
    saveManualAccountUsage(accountId, input);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "保存额度失败" }, { status: 400 });
  }
});
