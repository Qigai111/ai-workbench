import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { Agent, fetch as dispatchFetch, type RequestInit as DispatchOptions } from "undici";
import ipaddr from "ipaddr.js";
import type { z } from "zod";
import {
  consumeSiteAiQuota,
  readSiteAiCache,
  readUserDailyAiCalls,
  recordSiteAiTokens,
  resolveSiteAiConfig,
  SYSTEM_DAILY_SUMMARY_LIMIT,
  writeSiteAiCache,
  type ResolvedSiteAiConfig,
  type SiteAiFeature,
} from "@/db/site-ai";

export class SiteAiError extends Error {
  status: number;
  code: "disabled" | "quota" | "upstream" | "parse" | "config";

  constructor(message: string, status: number, code: SiteAiError["code"]) {
    super(message);
    this.name = "SiteAiError";
    this.status = status;
    this.code = code;
  }
}

const isPublicAddress = (value: string) => ipaddr.process(value).range() === "unicast";

async function resolveSafeAiAddresses(urlValue: string) {
  const url = new URL(urlValue);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new SiteAiError("AI 接口地址只能使用 HTTP 或 HTTPS", 400, "config");
  }
  if (process.env.AIW_ALLOW_PRIVATE_HOSTS === "true") return null;
  const hostname = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new SiteAiError("默认禁止访问本机或局域网地址，如需连接内网中转请在 .env.local 启用 AIW_ALLOW_PRIVATE_HOSTS=true", 400, "config");
  }
  const literal = isIP(hostname);
  const addresses = literal ? [{ address: hostname, family: literal }] : await lookup(hostname, { all: true, order: "verbatim" });
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new SiteAiError("AI 接口地址解析到非公网地址，已拒绝连接", 400, "config");
  }
  return addresses;
}

/**
 * Normalizes an OpenAI-compatible base URL into the chat completions endpoint.
 * Supports:
 * - https://api.openai.com -> https://api.openai.com/v1/chat/completions
 * - https://api.deepseek.com/v1 -> https://api.deepseek.com/v1/chat/completions
 * - https://open.bigmodel.cn/api/paas/v4 -> https://open.bigmodel.cn/api/paas/v4/chat/completions
 * - https://example.com/v1/chat/completions -> unchanged
 */
export function buildChatCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, "");
  const url = new URL(clean);
  const path = url.pathname.replace(/\/+$/, "");
  if (path.endsWith("/chat/completions")) return `${url.origin}${path}`;
  if (/\/v\d+(?:alpha|beta)?$/i.test(path) || /\/openai$/i.test(path)) {
    return `${url.origin}${path}/chat/completions`;
  }
  if (!path) return `${url.origin}/v1/chat/completions`;
  return `${url.origin}${path}/chat/completions`;
}

export function extractJsonFromModelText(raw: string): unknown {
  // Remove reasoning blocks produced by R1 / thinking models.
  const withoutThinking = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fenced = withoutThinking.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = (fenced ? fenced[1] : withoutThinking).trim();

  try {
    return JSON.parse(candidate);
  } catch {
    // Fallback: locate outermost JSON object or array.
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = candidate.indexOf("[");
    const lastBracket = candidate.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(candidate.slice(firstBracket, lastBracket + 1));
    }
    throw new Error("模型未返回有效的 JSON 格式");
  }
}

export function hashAiCacheKey(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 40);
}

export type AiFetchLike = (url: string, init: RequestInit) => Promise<{ status: number; text: string }>;

async function defaultSafeFetch(url: string, init: RequestInit): Promise<{ status: number; text: string }> {
  const addresses = await resolveSafeAiAddresses(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35_000);
  let agent: Agent | undefined;
  try {
    if (addresses) {
      agent = new Agent({
        connect: {
          autoSelectFamily: true,
          lookup: (_hostname, options, callback) => {
            const selected = options.family ? addresses.filter(({ family }) => family === options.family) : addresses;
            if (!selected.length) return callback(Object.assign(new Error("接口没有可用地址"), { code: "ENOTFOUND" }), "", 0);
            if (options.all) return callback(null, selected);
            callback(null, selected[0].address, selected[0].family);
          },
        },
      });
    }
    const reqInit: RequestInit = {
      ...init,
      redirect: "error",
      signal: controller.signal,
    };
    const response = agent
      ? await dispatchFetch(url, { ...(reqInit as DispatchOptions), dispatcher: agent })
      : await fetch(url, reqInit);
    const reader = response.body?.getReader();
    let text = "";
    let size = 0;
    if (reader) {
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1_000_000) {
          await reader.cancel();
          throw new SiteAiError("AI 接口返回内容过大", 502, "upstream");
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    }
    return { status: response.status, text };
  } catch (error) {
    if (error instanceof SiteAiError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new SiteAiError("AI 接口请求超时，请稍后再试", 504, "upstream");
    }
    throw new SiteAiError(error instanceof Error ? `AI 接口连接失败：${error.message.slice(0, 120)}` : "AI 接口连接失败", 502, "upstream");
  } finally {
    clearTimeout(timer);
    if (agent) await agent.destroy();
  }
}

interface RawChatCompletion {
  choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string };
}

function readMessageContent(parsed: RawChatCompletion): string {
  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("\n")
      .trim();
  }
  return "";
}

async function requestChatCompletion(
  config: Pick<ResolvedSiteAiConfig, "baseUrl" | "apiKey" | "model">,
  messages: Array<{ role: "system" | "user"; content: string }>,
  maxTokens: number,
  temperature: number,
  fetchImpl: AiFetchLike = defaultSafeFetch,
): Promise<{ content: string; inputTokens: number; outputTokens: number }> {
  const endpoint = buildChatCompletionsUrl(config.baseUrl);
  const body = JSON.stringify({
    model: config.model,
    temperature,
    max_tokens: maxTokens,
    messages,
  });

  const { status, text } = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${config.apiKey}`,
      "User-Agent": "ai-workbench/0.1",
    },
    body,
  });

  let parsed: RawChatCompletion;
  try {
    parsed = JSON.parse(text) as RawChatCompletion;
  } catch {
    throw new SiteAiError(`AI 接口返回了非 JSON 响应（HTTP ${status}）`, 502, "upstream");
  }

  if (status < 200 || status >= 300) {
    const detail = parsed.error?.message ? `：${String(parsed.error.message).slice(0, 140)}` : "";
    throw new SiteAiError(`AI 接口返回错误（HTTP ${status}）${detail}`, status === 429 ? 429 : 502, "upstream");
  }

  const content = readMessageContent(parsed);
  if (!content) {
    throw new SiteAiError("AI 接口未返回有效文本内容", 502, "upstream");
  }

  return {
    content,
    inputTokens: Number(parsed.usage?.prompt_tokens ?? 0),
    outputTokens: Number(parsed.usage?.completion_tokens ?? 0),
  };
}

export interface CallSiteAiJsonOptions<T> {
  userId: number;
  feature: Exclude<SiteAiFeature, "test">;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  cacheKey?: string;
  cacheTtlMs?: number;
  bypassCache?: boolean;
  maxTokens?: number;
  temperature?: number;
  fetchImpl?: AiFetchLike;
}

export interface SiteAiJsonResult<T> {
  data: T;
  cached: boolean;
  model: string;
  createdAt: string;
  remainingToday: number;
}

export async function callSiteAiJson<T>(options: CallSiteAiJsonOptions<T>): Promise<SiteAiJsonResult<T>> {
  const config = resolveSiteAiConfig();
  if (!config.enabled || !config.configured) {
    throw new SiteAiError("站长尚未启用或配置站点 AI 引擎，请联系站长在系统设置中完成配置", 503, "disabled");
  }

  const nowMs = Date.now();
  const isSystem = options.userId === 0 || options.feature === "news_summary";
  const dailyLimit = isSystem ? SYSTEM_DAILY_SUMMARY_LIMIT : config.dailyUserLimit;

  if (options.cacheKey && !options.bypassCache) {
    const hit = readSiteAiCache<T>(options.feature, options.cacheKey, nowMs);
    if (hit) {
      const parsed = options.schema.safeParse(hit.data);
      if (parsed.success) {
        const used = isSystem ? 0 : readUserDailyAiCalls(options.userId);
        return {
          data: parsed.data,
          cached: true,
          model: hit.model || config.model,
          createdAt: hit.createdAt,
          remainingToday: Math.max(0, dailyLimit - used),
        };
      }
    }
  }

  const quota = consumeSiteAiQuota(options.userId, options.feature, dailyLimit);
  if (!quota.allowed) {
    throw new SiteAiError(`今日站点 AI 使用次数已达上限（${dailyLimit} 次/天），请明天再试`, 429, "quota");
  }

  const completion = await requestChatCompletion(
    config,
    [
      { role: "system", content: options.systemPrompt },
      { role: "user", content: options.userPrompt },
    ],
    options.maxTokens ?? 1200,
    options.temperature ?? 0.3,
    options.fetchImpl,
  );

  recordSiteAiTokens(options.userId, options.feature, completion.inputTokens, completion.outputTokens);

  let rawJson: unknown;
  try {
    rawJson = extractJsonFromModelText(completion.content);
  } catch {
    throw new SiteAiError("AI 返回结果格式异常，请稍后重试", 502, "parse");
  }

  const validated = options.schema.safeParse(rawJson);
  if (!validated.success) {
    throw new SiteAiError("AI 返回字段不完整，请稍后重试", 502, "parse");
  }

  const createdAt = new Date(nowMs).toISOString();
  if (options.cacheKey && options.cacheTtlMs) {
    writeSiteAiCache(options.feature, options.cacheKey, validated.data, config.model, options.cacheTtlMs, nowMs);
  }

  return {
    data: validated.data,
    cached: false,
    model: config.model,
    createdAt,
    remainingToday: quota.remaining,
  };
}

export async function testSiteAiConnection(
  override?: { baseUrl?: string; apiKey?: string; model?: string },
  fetchImpl: AiFetchLike = defaultSafeFetch,
): Promise<{ ok: boolean; latencyMs: number; model: string; message: string }> {
  const stored = resolveSiteAiConfig();
  const baseUrl = override?.baseUrl?.trim() || stored.baseUrl;
  const apiKey = override?.apiKey?.trim() || stored.apiKey;
  const model = override?.model?.trim() || stored.model;
  if (!baseUrl || !apiKey || !model) {
    throw new SiteAiError("请先填写完整的接口地址、模型名称和 API Key", 400, "config");
  }
  const startedAt = Date.now();
  const completion = await requestChatCompletion(
    { baseUrl, apiKey, model },
    [
      { role: "system", content: "You are a connectivity test probe. Reply strictly with JSON: {\"ok\":true}" },
      { role: "user", content: "ping" },
    ],
    32,
    0,
    fetchImpl,
  );
  const latencyMs = Date.now() - startedAt;
  return {
    ok: true,
    latencyMs,
    model,
    message: `连接成功（${latencyMs} ms，回复：${completion.content.slice(0, 40)}）`,
  };
}
