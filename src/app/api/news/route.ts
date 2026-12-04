import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteNewsItem, listNewsItems, listNewsSources, togglePinNewsItem, type NewsCategory } from "@/db/news";
import { isSiteAdmin, resolveSiteAiConfig } from "@/db/site-ai";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { syncNewsFeeds } from "@/lib/news-sync";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

const postSchema = z.union([
  z.strictObject({ action: z.literal("sync") }),
  z.strictObject({ action: z.literal("pin"), id: z.number().int().positive(), pinned: z.boolean() }),
  z.strictObject({ action: z.literal("delete"), id: z.number().int().positive() }),
]);

export const GET = withWorkspace((request) => {
  const params = new URL(request.url).searchParams;
  const rawCategory = params.get("category") ?? "all";
  if (rawCategory !== "all" && rawCategory !== "model_release" && rawCategory !== "tech_news") {
    return NextResponse.json({ error: "资讯分类无效" }, { status: 400 });
  }
  const query = params.get("q") ?? "";
  const rawLimit = Number(params.get("limit") ?? 50);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.round(rawLimit))) : 50;

  const userId = workspaceId();
  const isAdmin = isSiteAdmin(userId);
  const items = listNewsItems({ category: rawCategory as NewsCategory | "all", query, limit });
  const sources = listNewsSources();
  const lastOkAt = sources
    .map((s) => s.lastOkAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1) ?? null;

  return NextResponse.json({
    items,
    isAdmin,
    aiEnabled: resolveSiteAiConfig().enabled,
    stats: {
      totalSources: sources.filter((s) => s.enabled).length,
      failedSources: sources.filter((s) => s.enabled && s.consecutiveFailures > 0).length,
      lastOkAt,
    },
    ...(isAdmin ? { sources } : {}),
  });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    if (!isSiteAdmin(workspaceId())) return NextResponse.json({ error: "仅站长可执行此操作" }, { status: 403 });
    const parsed = postSchema.parse(await readAuthBody(request, 8 * 1024));

    if (parsed.action === "sync") {
      const summary = await syncNewsFeeds({ force: true });
      return NextResponse.json({ ok: true, summary });
    }
    if (parsed.action === "pin") {
      const ok = togglePinNewsItem(parsed.id, parsed.pinned);
      return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "资讯不存在" }, { status: 404 });
    }
    const ok = deleteNewsItem(parsed.id);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "资讯不存在" }, { status: 404 });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "资讯操作失败") }, { status: 400 });
  }
});
