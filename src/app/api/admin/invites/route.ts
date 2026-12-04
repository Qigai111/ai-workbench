import { NextResponse } from "next/server";
import { z } from "zod";
import { createInviteToken, listInviteTokens, revokeInviteToken } from "@/db/identity";
import { isSiteAdmin } from "@/db/site-ai";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

const actionSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    note: z.string().trim().max(80).optional().default(""),
    maxUses: z.coerce.number().int().min(1).max(50).optional().default(1),
    ttlHours: z.coerce.number().int().min(1).max(24 * 30).optional().default(24),
  }),
  z.strictObject({
    action: z.literal("revoke"),
    id: z.coerce.number().int().positive(),
  }),
]);

export const GET = withWorkspace((request) => {
  if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const adminId = workspaceId();
  if (!isSiteAdmin(adminId)) return NextResponse.json({ error: "仅站长可查看邀请链接" }, { status: 403 });
  return NextResponse.json({ invites: listInviteTokens() });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const adminId = workspaceId();
    if (!isSiteAdmin(adminId)) return NextResponse.json({ error: "仅站长可管理邀请链接" }, { status: 403 });

    const parsed = actionSchema.parse(await readAuthBody(request, 8 * 1024));
    if (parsed.action === "create") {
      const created = createInviteToken(adminId, {
        note: parsed.note,
        maxUses: parsed.maxUses,
        ttlHours: parsed.ttlHours,
      });
      return NextResponse.json({
        invite: created.invite,
        invitePath: `/invite/${created.token}`,
        invites: listInviteTokens(),
      });
    }

    if (!revokeInviteToken(parsed.id)) {
      return NextResponse.json({ error: "找不到该邀请记录" }, { status: 404 });
    }
    return NextResponse.json({ invites: listInviteTokens() });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "邀请操作失败") }, { status: 400 });
  }
});
