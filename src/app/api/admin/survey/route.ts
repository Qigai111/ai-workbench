import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteSurveyResponseByAdmin, listSurveyResponses } from "@/db/survey";
import { isSiteAdmin } from "@/db/site-ai";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { SURVEY_MAINTAIN_OPTIONS, type SurveyMaintainOption } from "@/lib/survey";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

const adminSurveyActionSchema = z.strictObject({
  action: z.literal("delete"),
  id: z.coerce.number().int().positive(),
});

function parseMaintainFilter(request: Request): SurveyMaintainOption | "all" {
  const raw = new URL(request.url).searchParams.get("maintain") ?? "all";
  return SURVEY_MAINTAIN_OPTIONS.includes(raw as SurveyMaintainOption)
    ? (raw as SurveyMaintainOption)
    : "all";
}

export const GET = withWorkspace((request) => {
  if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  if (!isSiteAdmin(workspaceId())) return NextResponse.json({ error: "仅站长可查看问卷数据" }, { status: 403 });
  return NextResponse.json(listSurveyResponses({ maintain: parseMaintainFilter(request) }));
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    if (!isSiteAdmin(workspaceId())) return NextResponse.json({ error: "仅站长可管理问卷数据" }, { status: 403 });

    const parsed = adminSurveyActionSchema.parse(await readAuthBody(request, 8 * 1024));
    if (!deleteSurveyResponseByAdmin(parsed.id)) {
      return NextResponse.json({ error: "找不到该问卷记录" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, ...listSurveyResponses() });
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    }
    return NextResponse.json({ error: formatClientError(error, "操作失败") }, { status: 400 });
  }
});
