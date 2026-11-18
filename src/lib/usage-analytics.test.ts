import { describe, expect, it } from "vitest";
import { groupCosts, stepUsagePeriod, sumReported, usageDates, usageRange } from "@/lib/usage-analytics";

describe("usage analytics", () => {
  it("uses calendar periods, truncating the current period and preserving leap days", () => {
    const today = "2024-03-06";
    expect(usageRange("week", today, today)).toEqual({ start: "2024-03-04", end: today });
    expect(usageRange("week", "2024-03-03", today)).toEqual({ start: "2024-02-26", end: "2024-03-03" });
    expect(usageRange("month", "2024-02-29", today)).toEqual({ start: "2024-02-01", end: "2024-02-29" });
    expect(usageRange("day", "2024-02-29", today)).toEqual({ start: "2024-02-29", end: "2024-02-29" });
    expect(stepUsagePeriod("month", "2024-01-01", -1)).toBe("2023-12-01");
    expect(usageDates("2024-02-28", "2024-03-01")).toEqual(["2024-02-28", "2024-02-29", "2024-03-01"]);
  });

  it("distinguishes null from zero and never adds different currencies", () => {
    expect(sumReported([null, null])).toEqual({ value: null, reported: 0 });
    expect(sumReported([null, 0, 8])).toEqual({ value: 8, reported: 2 });
    expect(groupCosts([{ currency: "USD", actualCost: 30 }, { currency: "CNY", actualCost: 12 }, { currency: "USD", actualCost: -10 },
      { currency: "USD", actualCost: null }, { currency: null, actualCost: 40 }, { currency: "EUR", actualCost: 0 }]))
      .toEqual([["CNY", 12], ["EUR", 0], ["USD", 20]]);
  });
});
