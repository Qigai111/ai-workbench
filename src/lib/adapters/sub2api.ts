import { bearer, fetchJson } from "@/lib/adapters/http";
import { emptyCapabilities, type Adapter, type AdapterResult } from "@/lib/adapters/types";
import { isSub2ApiKey, SUB2API_MONEY_SCALE } from "@/lib/sub2api";
import { isCalendarDate, sub2apiBaseUrl } from "@/lib/validation";
import type { Account, Sub2ApiCounters, Sub2ApiSnapshot } from "@/lib/types";

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function money(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const scaled = Math.round(value * SUB2API_MONEY_SCALE);
  return Number.isSafeInteger(scaled) ? scaled : null;
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function counters(value: unknown, currency: string | null): Sub2ApiCounters | null {
  const data = record(value);
  if (!data) return null;
  const stats = { requests: count(data.requests), tokens: count(data.total_tokens), actualCost: currency ? money(data.actual_cost) : null };
  return Object.values(stats).some((item) => item !== null) ? stats : null;
}

export function parseSub2ApiUsage(value: unknown): Sub2ApiSnapshot {
  const body = record(value);
  if (!body || body.isValid !== true) throw new Error("Sub2API 未返回有效的 Key 用量");
  const currency = typeof body.unit === "string" && /^[A-Z]{3}$/.test(body.unit) ? body.unit : null;
  const walletBalance = currency && body.mode === "unrestricted" ? money(body.balance) : null;
  const usage = record(body.usage);
  const today = counters(usage?.today, currency);
  const total = counters(usage?.total, currency);
  const days = new Map<string, Sub2ApiCounters & { date: string }>();
  if (Array.isArray(body.daily_usage)) {
    for (const item of body.daily_usage) {
      const row = record(item);
      if (typeof row?.date !== "string" || !isCalendarDate(row.date)) continue;
      const stats = counters(row, currency);
      if (stats) days.set(row.date, { date: row.date, ...stats });
    }
  }
  if (walletBalance === null && !today && !total && !days.size) throw new Error("Sub2API 未返回可识别的用量字段");
  return { currency, walletBalance, today, total, days: [...days.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 31) };
}

export class Sub2ApiAdapter implements Adapter {
  async probe(account: Pick<Account, "baseUrl">, secret: string) {
    const { capabilities } = await this.fetchUsage(account, secret);
    return { capabilities, quotaPerUnit: null };
  }

  async fetchUsage(account: Pick<Account, "baseUrl">, secret: string): Promise<AdapterResult> {
    if (!isSub2ApiKey(secret)) throw new Error("Sub2API 模型 Key 格式无效");
    const response = await fetchJson(`${sub2apiBaseUrl(account.baseUrl)}/v1/usage`, { headers: bearer(secret), cache: "no-store" });
    if (response.status === 401 || response.status === 403) throw new Error("Sub2API 拒绝此模型 Key，请检查是否已失效或被限用");
    if (response.status < 200 || response.status >= 300) throw new Error(`Sub2API 用量接口返回 HTTP ${response.status}`);
    const sub2api = parseSub2ApiUsage(response.data);
    const capabilities = { ...emptyCapabilities(), account: true, todayUsage: sub2api.today !== null };
    return { capabilities, sub2api, quotaPerUnit: null, balanceQuota: null, usedQuota: null, consumedToday: null, planRemainingQuota: null, planResetAt: null };
  }
}
