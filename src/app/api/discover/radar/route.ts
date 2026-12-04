import { NextResponse } from "next/server";
import { z } from "zod";
import { readAiRadarPayload } from "@/db/ai-radar";
import { isSiteAdmin } from "@/db/site-ai";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { syncAiRadar } from "@/lib/ai-radar-sync";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

const syncBodySchema = z.strictObject({
  action: z.literal("sync"),
  scope: z.enum(["all", "leaderboard", "releases", "priceai"]).optional().default("all"),
});

export const GET = withWorkspace((request) => {
  if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const userId = workspaceId();
  return NextResponse.json({
    ...readAiRadarPayload(),
    isAdmin: isSiteAdmin(userId),
  });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const adminId = workspaceId();
    if (!isSiteAdmin(adminId)) {
      return NextResponse.json({ error: "仅站长可手动触发全站榜单与比价同步" }, { status: 403 });
    }
    const parsed = syncBodySchema.parse(await readAuthBody(request, 4 * 1024));
    const summary = await syncAiRadar(parsed.scope);
    return NextResponse.json({
      summary,
      ...readAiRadarPayload(),
      isAdmin: true,
    });
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    }
    return NextResponse.json({ error: formatClientError(error, "同步榜单与比价失败") }, { status: 400 });
  }
});
