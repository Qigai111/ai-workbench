import { NextResponse } from "next/server";
import { z } from "zod";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";
import {
  isSiteAdmin,
  readUserDailyAiCalls,
  resolveSiteAiConfig,
  saveSiteAiConfig,
} from "@/db/site-ai";
import { SiteAiError, testSiteAiConnection } from "@/lib/site-ai";

const updateSchema = z.strictObject({
  enabled: z.boolean(),
  baseUrl: z.string().trim().max(500),
  apiKey: z.string().trim().max(500).optional(),
  clearApiKey: z.boolean().optional(),
  model: z.string().trim().max(120),
  dailyUserLimit: z.coerce.number().int().min(1).max(500),
});

const testSchema = z.strictObject({
  baseUrl: z.string().trim().max(500).optional(),
  apiKey: z.string().trim().max(500).optional(),
  model: z.string().trim().max(120).optional(),
});

function publicStatusResponse(userId: number) {
  const config = resolveSiteAiConfig();
  const isAdmin = isSiteAdmin(userId);
  const usedToday = readUserDailyAiCalls(userId);
  const remainingToday = Math.max(0, config.dailyUserLimit - usedToday);

  return {
    configured: config.configured,
    enabled: config.enabled,
    isAdmin,
    dailyUserLimit: config.dailyUserLimit,
    usedToday,
    remainingToday,
    ...(isAdmin
      ? {
          adminConfig: {
            source: config.source,
            baseUrl: config.baseUrl,
            model: config.model,
            apiKeyHint: config.apiKeyHint,
            hasApiKey: Boolean(config.apiKey),
            dailyUserLimit: config.dailyUserLimit,
            enabled: config.enabled,
            updatedAt: config.updatedAt,
          },
        }
      : {}),
  };
}

export const GET = withWorkspace(() => {
  return NextResponse.json(publicStatusResponse(workspaceId()));
});

export const PATCH = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const userId = workspaceId();
    if (!isSiteAdmin(userId)) return NextResponse.json({ error: "仅站长可修改站点 AI 配置" }, { status: 403 });
    const parsed = updateSchema.parse(await readAuthBody(request, 16 * 1024));
    saveSiteAiConfig(userId, parsed);
    return NextResponse.json(publicStatusResponse(userId));
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: formatClientError(error, "请检查站点 AI 配置参数") }, { status: 400 });
  }
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    if (!isCurrentSession(request)) return NextResponse.json({ error: "请先登录" }, { status: 401 });
    const userId = workspaceId();
    if (!isSiteAdmin(userId)) return NextResponse.json({ error: "仅站长可测试站点 AI 连接" }, { status: 403 });
    const raw = await readAuthBody(request, 16 * 1024).catch(() => ({}));
    const parsed = testSchema.parse(raw ?? {});
    const result = await testSiteAiConnection(parsed);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    if (error instanceof SiteAiError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: formatClientError(error, "连通性测试失败") }, { status: 400 });
  }
});
