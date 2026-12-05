import { describe, expect, it } from "vitest";
import type { Subscription } from "@/lib/types";
import { accrueSubscriptionCosts, TEAM_SPEND_SCALE } from "@/lib/team-spend";

function subscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 1, accountId: null, name: "Plus", priceMinor: 2_000, currency: "USD", billingCycle: "monthly",
    renewDate: null, autoRenew: true, manualUsed: "", manualUpdatedAt: null, notes: "", archivedAt: null,
    createdAt: "2026-11-01T12:00:00Z", pricingUpdatedAt: null, ...overrides,
  };
}

describe("team subscription cost allocation", () => {
  it("splits a monthly plan by natural month days and preserves the full amount", () => {
    const november = accrueSubscriptionCosts([subscription()], "2026-11-01", "2026-11-30");
    expect(november).toEqual([{ currency: "USD", amount: 20 * TEAM_SPEND_SCALE, subscriptionCount: 1, unpricedSubscriptions: 0 }]);
    expect(accrueSubscriptionCosts([subscription()], "2026-11-20", "2026-11-20")[0].amount)
      .toBe(66_666_667);
  });

  it("uses the actual annual cycle day count, honors start and non-renewal dates", () => {
    const annual = subscription({ billingCycle: "yearly", priceMinor: 36_600, createdAt: "2024-01-01T00:00:00Z" });
    expect(accrueSubscriptionCosts([annual], "2024-01-01", "2024-12-31")[0].amount).toBe(366 * TEAM_SPEND_SCALE);
    expect(accrueSubscriptionCosts([annual], "2024-02-29", "2024-02-29")[0].amount).toBe(TEAM_SPEND_SCALE);
    expect(accrueSubscriptionCosts([annual], "2025-02-28", "2025-02-28")[0].amount).toBe(100_273_973);
    const expires = subscription({ createdAt: "2026-11-12T00:00:00Z", renewDate: "2026-11-20", autoRenew: false });
    expect(accrueSubscriptionCosts([expires], "2026-11-01", "2026-11-30")[0].amount).toBe(1_333_333_340);
  });

  it("uses Beijing boundaries across months and only applies the current price from its last edit", () => {
    const plan = subscription({ priceMinor: 3_100, createdAt: "2026-10-29T16:00:00Z", pricingUpdatedAt: "2026-10-30T16:00:00Z", archivedAt: "2026-11-01T16:00:00Z" });
    expect(accrueSubscriptionCosts([plan], "2026-10-29", "2026-11-03")[0])
      .toMatchObject({ amount: 203_333_334, subscriptionCount: 1, unpricedSubscriptions: 1 });
    expect(accrueSubscriptionCosts([plan], "2026-11-02", "2026-11-03")).toEqual([]);
  });

  it("keeps currencies separate and reports custom cycles and unsafe prices as unknown", () => {
    const costs = accrueSubscriptionCosts([
      subscription(),
      subscription({ id: 2, currency: "CNY", billingCycle: "custom" }),
      subscription({ id: 3, currency: "EUR", priceMinor: Number.MAX_SAFE_INTEGER }),
      subscription({ id: 4, currency: "GBP", priceMinor: null }),
      subscription({ id: 5, currency: "CAD", priceMinor: 0 }),
      subscription({ id: 6, currency: "JPY", autoRenew: false, renewDate: null }),
    ], "2026-11-20", "2026-11-20");
    expect(costs.map(({ currency }) => currency)).toEqual(["CAD", "CNY", "EUR", "GBP", "JPY", "USD"]);
    expect(costs[0]).toMatchObject({ amount: 0, unpricedSubscriptions: 0 });
    for (const cost of costs.filter(({ currency }) => ["CNY", "EUR", "GBP"].includes(currency))) {
      expect(cost).toMatchObject({ amount: null, unpricedSubscriptions: 1 });
    }
    expect(costs[4]).toMatchObject({ currency: "JPY", amount: 66_666_667, unpricedSubscriptions: 0 });
    expect(costs.at(-1)?.amount).not.toBeNull();
  });
});
