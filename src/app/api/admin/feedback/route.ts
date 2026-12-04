import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteFeedbackByAdmin,
  listAllFeedback,
  MAX_ADMIN_NOTE_LENGTH,
  updateFeedbackByAdmin,
} from "@/db/feedback";
import { isSiteAdmin } from "@/db/site-ai";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackStatus,
} from "@/lib/feedback";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

const adminActionSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("update"),
    id: z.coerce.number().int().positive(),
    status: z.enum(FEEDBACK_STATUSES).optional(),
    adminNote: z.string().max(MAX_ADMIN_NOTE_LENGTH).optional(),
  }),
  z.strictObject({
    action: z.literal("delete"),
    id: z.coerce.number().int().positive(),
  }),
]);

function parseFilterParams(request: Request): {
  status: FeedbackStatus | "all";
  category: FeedbackCategory | "all";
} {
  const url = new URL(request.url);
  const rawStatus = url.searchParams.get("status") ?? "all";
  const rawCategory = url.searchParams.get("category") ?? "all";
  const status = FEEDBACK_STATUSES.includes(rawStatus as FeedbackStatus)
    ? (rawStatus as FeedbackStatus)
    : "all";
  const category = FEEDBACK_CATEGORIES.includes(rawCategory as FeedbackCategory)
    ? (rawCategory as FeedbackCategory)
    : "all";
  return { status, category };
}

export const GET = withWorkspace((request) => {
  if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const adminId = workspaceId();
  if (!isSiteAdmin(adminId)) return NextResponse.json({ error: "仅站长可查看用户反馈" }, { status: 403 });
  const filters = parseFilterParams(request);
  return NextResponse.json(listAllFeedback(filters));
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const adminId = workspaceId();
    if (!isSiteAdmin(adminId)) return NextResponse.json({ error: "仅站长可管理用户反馈" }, { status: 403 });

    const parsed = adminActionSchema.parse(await readAuthBody(request, 16 * 1024));
    if (parsed.action === "update") {
      if (parsed.status === undefined && parsed.adminNote === undefined) {
        return NextResponse.json({ error: "请指定要更新的状态或备注" }, { status: 400 });
      }
      const updated = updateFeedbackByAdmin(parsed.id, {
        status: parsed.status,
        adminNote: parsed.adminNote,
      });
      if (!updated) return NextResponse.json({ error: "找不到该反馈记录" }, { status: 404 });
      return NextResponse.json({ item: updated, ...listAllFeedback() });
    }

    if (!deleteFeedbackByAdmin(parsed.id)) {
      return NextResponse.json({ error: "找不到该反馈记录" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, ...listAllFeedback() });
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    }
    return NextResponse.json({ error: formatClientError(error, "处理反馈失败") }, { status: 400 });
  }
});
