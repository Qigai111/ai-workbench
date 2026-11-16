import type { Account } from "@/lib/types";
import { fetchJson, fetchJsonExternal } from "@/lib/adapters/http";
import type { Adapter, AdapterCapabilities, AdapterResult } from "@/lib/adapters/types";
import { emptyCapabilities } from "@/lib/adapters/types";

const DEFAULT_URL = "https://open.bigmodel.cn/api/monitor/usage/quota/limit";

interface LimitItem { type?: string; percentage?: number; nextResetTime?: number }
interface GlmResponse {
  data?: { limits?: LimitItem[]; level?: string };
  code?: number;
  msg?: string;
}

function parsePercent(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.min(100, Math.round(value)));
  return null;
}

function parseEpochMs(value: unknown): string | null {
  if (typeof value === "number" && value > 0) {
    const ms = value < 10_000_000_000 ? value * 1000 : value;
    return new Date(ms).toISOString();
  }
  return null;
}

async function fetchUsageRaw(baseUrl: string | null, secret: string): Promise<{ ok: boolean; data: GlmResponse | null; error?: string }> {
  // If baseUrl is set (e.g. for testing), use it and apply SSRF guard; otherwise use the well-known URL directly.
  const url = baseUrl ? `${baseUrl.replace(/\/+$/, "")}/api/monitor/usage/quota/limit` : DEFAULT_URL;
  const fetcher = baseUrl ? fetchJson : fetchJsonExternal;
  try {
    // GLM monitoring endpoint uses the raw API key without Bearer prefix
    const response = await fetcher(url, { headers: { Authorization: secret } });
    if (response.status === 401 || response.status === 403) return { ok: false, data: null, error: "API Key 无效或无 GLM Coding Plan 订阅" };
    if (response.status < 200 || response.status >= 300) return { ok: false, data: null, error: `接口返回 HTTP ${response.status}` };
    const body = response.data as GlmResponse;
    if (!body?.data?.limits) return { ok: false, data: null, error: "响应格式不符合预期（确认 API Key 对应套餐账号）" };
    return { ok: true, data: body };
  } catch (error) {
    return { ok: false, data: null, error: error instanceof Error ? error.message.slice(0, 200) : "请求失败" };
  }
}

export class GlmCodingAdapter implements Adapter {
  async probe(account: Account, secret: string): Promise<{ capabilities: AdapterCapabilities; quotaPerUnit: number | null }> {
    const capabilities = emptyCapabilities();
    const { ok, data, error } = await fetchUsageRaw(account.baseUrl, secret);
    if (!ok || !data) throw new Error(error ?? "GLM Coding Plan 连接失败");
    const limits = data.data?.limits ?? [];
    capabilities.account = true;
    capabilities.todayUsage = limits.length > 0;
    capabilities.plan = limits.length > 1;
    return { capabilities, quotaPerUnit: null };
  }

  async fetchUsage(account: Account, secret: string): Promise<AdapterResult> {
    const capabilities = emptyCapabilities();
    const { ok, data, error } = await fetchUsageRaw(account.baseUrl, secret);
    if (!ok || !data) throw new Error(error ?? "GLM Coding Plan 同步失败");

    const limits = data.data?.limits ?? [];
    const level = data.data?.level ?? null;
    capabilities.account = true;
    capabilities.todayUsage = limits.length > 0;
    capabilities.plan = limits.length > 1;

    // GLM returns limits ordered: first is 5h window (rolling), second is weekly
    const rolling = limits[0];
    const weekly = limits[1] ?? null;

    const rollingPercent = parsePercent(rolling?.percentage);
    const rollingResetAt = parseEpochMs(rolling?.nextResetTime);
    const weeklyPercent = parsePercent(weekly?.percentage);
    const weeklyResetAt = parseEpochMs(weekly?.nextResetTime);

    // No monthly window for GLM - use weekly as the primary plan window
    const primaryRemaining = weeklyPercent !== null
      ? Math.max(0, 100 - weeklyPercent)
      : (rollingPercent !== null ? Math.max(0, 100 - rollingPercent) : null);
    const primaryResetAt = weeklyResetAt ?? rollingResetAt;

    return {
      capabilities,
      quotaPerUnit: null,
      balanceQuota: null,
      usedQuota: null,
      consumedToday: null,
      planRemainingQuota: primaryRemaining,
      planResetAt: primaryResetAt,
      rollingPercent,
      rollingResetAt,
      weeklyPercent,
      weeklyResetAt,
      planTier: level ? String(level).toUpperCase() : null,
    };
  }
}
