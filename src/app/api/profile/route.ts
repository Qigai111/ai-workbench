import { NextResponse } from "next/server";
import { sessionUser, updateTeamAlias } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { getDb } from "@/db/client";
import { z } from "zod";

const profileSchema = z.object({ teamAlias: z.string() });

export const GET = withWorkspace((request) => {
  const user = sessionUser(requestToken(request));
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const totals = getDb().prepare(`SELECT
    (SELECT COUNT(*) FROM accounts WHERE archived_at IS NULL) AS accounts,
    (SELECT COUNT(*) FROM subscriptions WHERE archived_at IS NULL) AS subscriptions`).get()!;
  return NextResponse.json({
    profile: { username: user.username, teamAlias: user.teamAlias },
    workspace: {
      accounts: Number(totals.accounts),
      subscriptions: Number(totals.subscriptions),
    },
  });
});

export const PATCH = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const profile = profileSchema.parse(await readAuthBody(request, 4096));
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const teamAlias = updateTeamAlias(user.id, profile.teamAlias);
    return NextResponse.json({ profile: { username: user.username, teamAlias } });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "请检查个人设置格式") }, { status: 400 });
  }
});
