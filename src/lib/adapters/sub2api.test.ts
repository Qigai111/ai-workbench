import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSub2ApiUsage, Sub2ApiAdapter } from "@/lib/adapters/sub2api";
import { fetchJson } from "@/lib/adapters/http";
import { sub2apiBaseUrl } from "@/lib/validation";
import type { Account } from "@/lib/types";

vi.mock("@/lib/adapters/http", { spy: true });
const fetchMock = vi.mocked(fetchJson);
const account: Pick<Account, "baseUrl"> = { baseUrl: "https://relay.example/v1/" };
const adapter = new Sub2ApiAdapter();

afterEach(() => vi.resetAllMocks());

describe("Sub2API /v1/usage", () => {
  it("keeps wallet balance separate from Key counters and preserves small real charges", () => {
    expect(parseSub2ApiUsage({
      isValid: true, mode: "unrestricted", unit: "USD", balance: 17.12345678,
      usage: {
        today: { requests: 0, total_tokens: 0, actual_cost: 0 },
        total: { requests: 2, total_tokens: 4001, actual_cost: 0.00001234, cost: 10 },
      },
      daily_usage: [{ date: "2026-10-22", requests: 2, total_tokens: 4001, actual_cost: 0.00001234 }],
    })).toEqual({
      currency: "USD", walletBalance: 1712345678,
      today: { requests: 0, tokens: 0, actualCost: 0 },
      total: { requests: 2, tokens: 4001, actualCost: 1234 },
      days: [{ date: "2026-10-22", requests: 2, tokens: 4001, actualCost: 1234 }],
    });
  });

  it("does not substitute list price, interpret subscription remaining as wallet balance or invent data for missing dates", () => {
    const result = parseSub2ApiUsage({
      isValid: true, mode: "subscription", unit: "USD", balance: 10, remaining: 3,
      usage: { today: { requests: 1, total_tokens: 2, cost: 9 } },
      daily_usage: [{ date: "2026-02-31", requests: 1 }],
    });
    expect(result).toMatchObject({ walletBalance: null, today: { requests: 1, tokens: 2, actualCost: null }, total: null, days: [] });
    expect(parseSub2ApiUsage({ isValid: true, usage: { today: { requests: 1, actual_cost: 9 } } }).today?.actualCost).toBeNull();
  });

  it.each([null, {}, { isValid: false }, { isValid: true, usage: { today: { cost: 9 } } }])("rejects invalid or empty usage: %j", (body) => {
    expect(() => parseSub2ApiUsage(body)).toThrow();
  });

  it("uses one uncached GET with Bearer auth and normalizes /v1 addresses", async () => {
    fetchMock.mockResolvedValueOnce({ status: 200, data: { isValid: true, usage: { today: { requests: 1 } } } });
    const result = await adapter.fetchUsage(account, "sk-fixture");
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("https://relay.example/v1/usage", { headers: { Authorization: "Bearer sk-fixture" }, cache: "no-store" });
    expect(result).toMatchObject({ capabilities: { account: true, todayUsage: true }, consumedToday: null });
  });

  it("does not surface arbitrary error text returned by the upstream", async () => {
    fetchMock.mockResolvedValueOnce({ status: 401, data: { message: "upstream response" } });
    await expect(adapter.probe(account, "sk-fixture")).rejects.toThrow("拒绝此模型 Key");
  });

  it.each(["http://relay.example", "https://user:pass@relay.example/v1", "https://relay.example/v1?debug=1", "https://relay.example/other"])("rejects unsuitable URL: %s", (input) => {
    expect(() => sub2apiBaseUrl(input)).toThrow();
  });
});
