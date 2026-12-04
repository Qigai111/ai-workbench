import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createUserFeedback,
  FeedbackRateLimitError,
  listUserOwnFeedback,
  MAX_FEEDBACK_LENGTH,
  MIN_FEEDBACK_LENGTH,
} from "@/db/feedback";
import { sessionUser } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { FEEDBACK_CATEGORIES } from "@/lib/feedback";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

const submitFeedbackSchema = z.strictObject({
  category: z.enum(FEEDBACK_CATEGORIES).default("ux"),
  content: z.string().trim().min(MIN_FEEDBACK_LENGTH, `反馈内容至少需要 ${MIN_FEEDBACK_LENGTH} 个字符`).max(MAX_FEEDBACK_LENGTH, `反馈内容不能超过 ${MAX_FEEDBACK_LENGTH} 个字符`),
  pagePath: z.string().trim().max(200).optional().default(""),
});

export const GET = withWorkspace((request) => {
  const user = sessionUser(requestToken(request));
  if (!user || user.id !== workspaceId()) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  return NextResponse.json({ items: listUserOwnFeedback(user.id) });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user || user.id !== workspaceId()) {
      return NextResponse.json({ error: "请先登录" }, { status: 401 });
    }

    const parsed = submitFeedbackSchema.parse(await readAuthBody(request, 16 * 1024));
    const item = createUserFeedback({
      userId: user.id,
      username: user.username,
      teamAlias: user.teamAlias,
      category: parsed.category,
      pagePath: parsed.pagePath,
      content: parsed.content,
    });
    return NextResponse.json({ item, items: listUserOwnFeedback(user.id) }, { status: 201 });
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    }
    if (error instanceof FeedbackRateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "请检查反馈内容格式" }, { status: 400 });
    }
    return NextResponse.json({ error: formatClientError(error, "提交反馈失败，请稍后重试") }, { status: 400 });
  }
});
