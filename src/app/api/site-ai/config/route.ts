import { NextResponse } from "next/server";
import { z } from "zod";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";
import {
  isSiteAdmin,
  readTodaySiteAiSummary,
  readUserDailyAiCalls,
  resolveSiteAiConfig,
  saveSiteAiConfig,
} from "@/db/site-ai";
import { getAccount, getCredential, listAccounts } from "@/db/repositories";
import { SiteAiError, testSiteAiConnection } from "@/lib/site-ai";
import { suggestedImportTarget } from "@/lib/site-ai-presets";

const IMPORTABLE_ADAPTERS = new Set(["sub2api", "glmcoding", "newapi", "oneapi"]);

const updateSchema = z.strictObject({
  enabled: z.boolean(),
  baseUrl: z.string().trim().max(500).optional().default(""),
  apiKey: z.string().trim().max(500).optional(),
  clearApiKey: z.boolean().optional(),
  importFromAccountId: z.coerce.number().int().positive().optional(),
  model: z.string().trim().max(120),
  dailyUserLimit: z.coerce.number().int().min(1).max(500),
});

const testSchema = z.strictObject({
  baseUrl: z.string().trim().max(500).optional(),
  apiKey: z.string().trim().max(500).optional(),
  importFromAccountId: z.coerce.number().int().positive().optional(),
  model: z.string().trim().max(120).optional(),
});

function readImportableAccounts() {
  return listAccounts()
    .filter((acc) => IMPORTABLE_ADAPTERS.has(acc.adapter) && acc.credentialKind === "model_key" && acc.credentialHint)
    .map((acc) => {
      const target = suggestedImportTarget(acc.adapter, acc.baseUrl);
      return {
        id: acc.id,
        name: acc.name,
        adapter: acc.adapter,
        credentialHint: acc.credentialHint ?? "",
        suggestedBaseUrl: target.baseUrl,
        suggestedModel: target.defaultModel,
      };
    });
}

function resolveAccountImport(accountId: number): { apiKey: string; suggestedBaseUrl: string; suggestedModel: string } {
  const account = getAccount(accountId);
  if (!account || !IMPORTABLE_ADAPTERS.has(account.adapter)) {
    throw new Error("所选账户不存在或不支持作为站点 AI 接口");
  }
  const cred = getCredential(accountId);
  if (!cred || cred.kind !== "model_key" || !cred.secret.trim()) {
    throw new Error("所选账户未保存可用于对话的模型 API Key");
  }
  const target = suggestedImportTarget(account.adapter, account.baseUrl);
  return {
    apiKey: cred.secret.trim(),
    suggestedBaseUrl: target.baseUrl,
    suggestedModel: target.defaultModel,
  };
}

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
          importableAccounts: readImportableAccounts(),
          todayStats: readTodaySiteAiSummary(),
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

    let baseUrl = parsed.baseUrl;
    let apiKey = parsed.apiKey;
    let model = parsed.model;

    if (parsed.importFromAccountId) {
      const imported = resolveAccountImport(parsed.importFromAccountId);
      apiKey = imported.apiKey;
      if (!baseUrl) baseUrl = imported.suggestedBaseUrl;
      if (!model) model = imported.suggestedModel;
    }

    saveSiteAiConfig(userId, {
      enabled: parsed.enabled,
      baseUrl,
      apiKey,
      clearApiKey: parsed.clearApiKey,
      model,
      dailyUserLimit: parsed.dailyUserLimit,
    });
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

    let baseUrl = parsed.baseUrl;
    let apiKey = parsed.apiKey;
    let model = parsed.model;
    if (parsed.importFromAccountId) {
      const imported = resolveAccountImport(parsed.importFromAccountId);
      apiKey = imported.apiKey;
      if (!baseUrl) baseUrl = imported.suggestedBaseUrl;
      if (!model) model = imported.suggestedModel;
    }

    const result = await testSiteAiConnection({ baseUrl, apiKey, model });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    if (error instanceof SiteAiError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: formatClientError(error, "连通性测试失败") }, { status: 400 });
  }
});
