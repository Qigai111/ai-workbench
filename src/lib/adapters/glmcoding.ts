import { z } from "zod";
import { apiUrl, fetchJson, fetchJsonExternal } from "@/lib/adapters/http";
import { emptyCapabilities, type Adapter, type AdapterResult } from "@/lib/adapters/types";
import type { Account, GlmCodingSnapshot, GlmQuotaWindow } from "@/lib/types";

const QUOTA_PATH = "/api/monitor/usage/quota/limit";
const DEFAULT_URL = `https://open.bigmodel.cn${QUOTA_PATH}`;
const wrapper = z.object({ code: z.literal(200), success: z.literal(true), data: z.object({ level: z.unknown().optional(), limits: z.array(z.unknown()) }) });
const limitRow = z.object({
  type: z.string(),
  unit: z.number(),
  number: z.number(),
  percentage: z.unknown().optional(),
  nextResetTime: z.unknown().optional(),
  usage: z.unknown().optional(),
  currentValue: z.unknown().optional(),
  remaining: z.unknown().optional(),
});
const count = z.number().int().nonnegative();
const percent = z.number().min(0).max(100);

function resetTime(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function parseGlmCodingQuota(payload: unknown): GlmCodingSnapshot {
  const parsed = wrapper.safeParse(payload);
  if (!parsed.success) throw new Error("智谱未返回有效的 Coding Plan 用量");
  const { limits, level } = parsed.data.data;
  const rows = limits.flatMap((item) => {
    const row = limitRow.safeParse(item);
    return row.success ? [row.data] : [];
  });
  // V2 returns MCP and model windows in the same array, in no meaningful order.
  function find(type: string, unit: number, duration: number) {
    const matches = rows.filter((row) => row.type === type && row.unit === unit && row.number === duration);
    return matches.length === 1 ? matches[0] : null;
  }
  function model(unit: number, duration: number): GlmQuotaWindow | null {
    const row = find("TOKENS_LIMIT", unit, duration);
    const usedPercent = percent.safeParse(row?.percentage).data ?? null;
    return usedPercent === null ? null : { usedPercent, resetAt: resetTime(row?.nextResetTime) };
  }

  const fiveHour = model(3, 5);
  const weekly = model(6, 1);
  const row = find("TIME_LIMIT", 5, 1);
  const total = count.safeParse(row?.usage).data ?? null;
  const used = count.safeParse(row?.currentValue).data ?? null;
  const remaining = count.safeParse(row?.remaining).data ?? null;
  const usedPercent = percent.safeParse(row?.percentage).data ?? null;
  const mcp = row && [total, used, remaining, usedPercent].some((value) => value !== null)
    ? { total, used, remaining, usedPercent, resetAt: resetTime(row.nextResetTime) }
    : null;
  if (!fiveHour && !weekly && !mcp) throw new Error("智谱接口未返回可识别的 5 小时、每周或 MCP 额度");
  const tier = typeof level === "string" && /^(lite|pro|max)$/i.test(level) ? level.toUpperCase() : null;
  return { tier, fiveHour, weekly, mcp };
}

export class GlmCodingAdapter implements Adapter {
  async probe(account: Pick<Account, "baseUrl">, secret: string) {
    const { capabilities } = await this.fetchUsage(account, secret);
    return { capabilities, quotaPerUnit: null };
  }

  async fetchUsage(account: Pick<Account, "baseUrl">, secret: string): Promise<AdapterResult> {
    if (!/^[\x21-\x7e]+$/.test(secret)) throw new Error("智谱 API Key 格式无效");
    const options = { headers: { Authorization: secret }, cache: "no-store" } as const;
    const response = account.baseUrl ? await fetchJson(apiUrl(account.baseUrl, QUOTA_PATH), options) : await fetchJsonExternal(DEFAULT_URL, options);
    if (response.status === 401 || response.status === 403) throw new Error("智谱 API Key 无效或无 Coding Plan 订阅");
    if (response.status < 200 || response.status >= 300) throw new Error(`智谱用量接口返回 HTTP ${response.status}`);
    const glmCoding = parseGlmCodingQuota(response.data);
    const capabilities = { ...emptyCapabilities(), account: true, plan: true, fiveHour: !!glmCoding.fiveHour, weekly: !!glmCoding.weekly, mcp: !!glmCoding.mcp };
    return { capabilities, glmCoding, quotaPerUnit: null, balanceQuota: null, usedQuota: null, consumedToday: null, planRemainingQuota: null, planResetAt: null };
  }
}
