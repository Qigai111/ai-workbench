import type { Account } from "@/lib/types";
import { fetchJson, fetchJsonExternal } from "@/lib/adapters/http";
import type { Adapter, AdapterCapabilities, AdapterResult } from "@/lib/adapters/types";
import { emptyCapabilities } from "@/lib/adapters/types";

const DEFAULT_URL = "https://opencode.ai/zen/go/v1/usage";

interface GoWindow { status?: string; percent?: number; resetsAt?: string }
interface GoUsage { rolling?: GoWindow; weekly?: GoWindow; monthly?: GoWindow }

function parsePercent(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.min(100, Math.round(value)));
  return null;
}

function parseResetAt(value: unknown): string | null {
  if (typeof value === "string" && value) {
    const ts = Date.parse(value);
    return Number.isNaN(ts) ? null : new Date(ts).toISOString();
  }
  return null;
}

async function fetchUsageRaw(baseUrl: string | null, secret: string): Promise<{ ok: boolean; usage: GoUsage | null; error?: string }> {
  // If baseUrl is set (e.g. for testing), use it and apply SSRF guard; otherwise use the well-known URL directly.
  const url = baseUrl ? `${baseUrl.replace(/\/+$/, "")}/zen/go/v1/usage` : DEFAULT_URL;
  const fetcher = baseUrl ? fetchJson : fetchJsonExternal;
  try {
    const response = await fetcher(url, { headers: { Authorization: `Bearer ${secret}` } });
    if (response.status === 401 || response.status === 403) return { ok: false, usage: null, error: "API Key 无效或未订阅 OpenCode Go" };
    if (response.status < 200 || response.status >= 300) return { ok: false, usage: null, error: `接口返回 HTTP ${response.status}` };
    const body = response.data as Record<string, unknown>;
    const usage = body.usage as GoUsage | undefined;
    if (!usage) return { ok: false, usage: null, error: "响应格式不符合预期" };
    return { ok: true, usage };
  } catch (error) {
    return { ok: false, usage: null, error: error instanceof Error ? error.message.slice(0, 200) : "请求失败" };
  }
}

export class OpenCodeGoAdapter implements Adapter {
  async probe(account: Account, secret: string): Promise<{ capabilities: AdapterCapabilities; quotaPerUnit: number | null }> {
    const capabilities = emptyCapabilities();
    const { ok, usage, error } = await fetchUsageRaw(account.baseUrl, secret);
    if (!ok || !usage) throw new Error(error ?? "OpenCode Go 连接失败");
    capabilities.account = true;
    capabilities.todayUsage = usage.rolling !== undefined;
    capabilities.plan = usage.weekly !== undefined || usage.monthly !== undefined;
    return { capabilities, quotaPerUnit: null };
  }

  async fetchUsage(account: Account, secret: string): Promise<AdapterResult> {
    const capabilities = emptyCapabilities();
    const { ok, usage, error } = await fetchUsageRaw(account.baseUrl, secret);
    if (!ok || !usage) throw new Error(error ?? "OpenCode Go 同步失败");

    capabilities.account = true;
    capabilities.todayUsage = usage.rolling !== undefined;
    capabilities.plan = usage.weekly !== undefined || usage.monthly !== undefined;

    const rollingPercent = parsePercent(usage.rolling?.percent);
    const rollingResetAt = parseResetAt(usage.rolling?.resetsAt);
    const weeklyPercent = parsePercent(usage.weekly?.percent);
    const weeklyResetAt = parseResetAt(usage.weekly?.resetsAt);
    const monthlyPercent = parsePercent(usage.monthly?.percent);
    const monthlyResetAt = parseResetAt(usage.monthly?.resetsAt);

    return {
      capabilities,
      quotaPerUnit: null,
      balanceQuota: null,
      usedQuota: null,
      consumedToday: null,
      planRemainingQuota: monthlyPercent !== null ? Math.max(0, 100 - monthlyPercent) : null,
      planResetAt: monthlyResetAt,
      rollingPercent,
      rollingResetAt,
      weeklyPercent,
      weeklyResetAt,
      planTier: null,
    };
  }
}
