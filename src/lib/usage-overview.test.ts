import { expect, it } from "vitest";
import type { AnalyticsDay } from "@/lib/usage-analytics";
import { summarizeUsage } from "@/lib/usage-overview";

it("keeps currency and month boundaries separate, and never turns gaps into zeros", () => {
  const base: AnalyticsDay = { date: "2026-06-01", currency: "USD", actualCost: 0, requests: 0, tokens: 0, sampledAt: "", modelsCurrent: true, models: [] };
  const summary = summarizeUsage("2026-06-02", [{ days: [{ ...base, date: "2026-05-31", actualCost: 400 }, base] }, { days: [
    { ...base, actualCost: 20, currency: "CNY", modelsCurrent: false },
    { ...base, date: "2026-06-02", actualCost: null, requests: null, tokens: null },
  ] }]);
  expect(summary.periods[0]).toMatchObject({ costs: [], tokens: null, requests: null });
  expect(summary.periods[1].costs).toEqual([["CNY", 20], ["USD", 0]]);
  expect(summary.periods[2].costs).toEqual([["CNY", 20], ["USD", 0]]);
  expect(summary.trend.at(-1)).toMatchObject({ costs: [] });
  expect(summary.incompleteModels).toBe(true);
});
