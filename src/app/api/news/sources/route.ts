import { NextResponse } from "next/server";
import { z } from "zod";
import { createNewsSource, deleteNewsSource, listNewsSources, toggleNewsSource } from "@/db/news";
import { isSiteAdmin } from "@/db/site-ai";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

const actionSchema = z.union([
  z.strictObject({
    action: z.literal("add"),
    name: z.string().trim().min(1).max(80),
    category: z.enum(["model_release", "tech_news"]),
    url: z.string().trim().min(8).max(500),
  }),
  z.strictObject({
    action: z.literal("toggle"),
    id: z.number().int().positive(),
    enabled: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("delete"),
    id: z.number().int().positive(),
  }),
]);

export const GET = withWorkspace(() => {
  if (!isSiteAdmin(workspaceId())) return NextResponse.json({ error: "仅站长可查看订阅源配置" }, { status: 403 });
  return NextResponse.json({ sources: listNewsSources() });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    if (!isSiteAdmin(workspaceId())) return NextResponse.json({ error: "仅站长可管理订阅源" }, { status: 403 });
    const parsed = actionSchema.parse(await readAuthBody(request, 16 * 1024));

    if (parsed.action === "add") {
      const source = createNewsSource(parsed);
      return NextResponse.json({ ok: true, source, sources: listNewsSources() });
    }
    if (parsed.action === "toggle") {
      const ok = toggleNewsSource(parsed.id, parsed.enabled);
      if (!ok) return NextResponse.json({ error: "订阅源不存在" }, { status: 404 });
      return NextResponse.json({ ok: true, sources: listNewsSources() });
    }
    const ok = deleteNewsSource(parsed.id);
    if (!ok) return NextResponse.json({ error: "订阅源不存在" }, { status: 404 });
    return NextResponse.json({ ok: true, sources: listNewsSources() });
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "请检查订阅源参数") }, { status: 400 });
  }
});
