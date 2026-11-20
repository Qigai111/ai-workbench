import { NextResponse } from "next/server";
import { sessionUser, updateTeamAlias } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/validation";
import { getDb } from "@/db/client";
import { z } from "zod";

const profileSchema = z.object({ teamAlias: z.string() });

export const GET = withWorkspace((request) => {
  const user = sessionUser(requestToken(request));
  if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const totals = getDb().prepare(`SELECT
    (SELECT COUNT(*) FROM accounts WHERE archived_at IS NULL) AS accounts,
    (SELECT COUNT(*) FROM subscriptions WHERE archived_at IS NULL) AS subscriptions,
    (SELECT COUNT(*) FROM tasks WHERE archived_at IS NULL AND paused = 0) AS active_tasks`).get()!;
  return NextResponse.json({
    profile: { username: user.username, teamAlias: user.teamAlias },
    workspace: {
      accounts: Number(totals.accounts),
      subscriptions: Number(totals.subscriptions),
      activeTasks: Number(totals.active_tasks),
    },
  });
});

export const PATCH = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const profile = profileSchema.parse(await request.json());
    const teamAlias = updateTeamAlias(user.id, profile.teamAlias);
    return NextResponse.json({ profile: { username: user.username, teamAlias } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});
