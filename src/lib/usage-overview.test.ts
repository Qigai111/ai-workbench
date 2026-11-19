import { expect, it } from "vitest";
import type { AnalyticsDay } from "@/lib/usage-analytics";
import { summarizeUsage } from "@/lib/usage-overview";

it("keeps currency and month boundaries separate, and never turns gaps into zeros", () => {
  const base: AnalyticsDay = { date: "2026-06-01", currency: "USD", actualCost: 0, requests: 0, tokens: 0, sampledAt: "", modelsCurrent: true, modelsCheckedOn: "2026-06-01", models: [] };
  const summary = summarizeUsage("2026-06-02", [{ id: 1, name: "One", days: [{ ...base, date: "2026-05-31", actualCost: 400 }, base] }, { id: 2, name: "Two", days: [
    { ...base, actualCost: 20, currency: "CNY", modelsCurrent: false },
    { ...base, date: "2026-06-02", actualCost: null, requests: null, tokens: null },
  ] }]);
  expect(summary.periods[0]).toMatchObject({ costs: [], tokens: null, requests: null });
  expect(summary.periods[1].costs).toEqual([["CNY", 20], ["USD", 0]]);
  expect(summary.periods[2].costs).toEqual([["CNY", 20], ["USD", 0]]);
  const [day, week, month] = summary.periods;
  expect(day.trend.at(-1)).toMatchObject({ costs: [] });
  expect(day.trend).toHaveLength(7);
  expect(day.accounts).toEqual([]);
  expect(week.accounts).toEqual([{ currency: "CNY", rows: [{ key: "2", name: "Two", amount: 20 }] },
    { currency: "USD", rows: [{ key: "1", name: "One", amount: 0 }] }]);
  expect(month.incompleteModels).toBe(true);
});

it("ranks the selected period and merges verified model costs across accounts only in the same currency", () => {
  const day = (date: string, model: string, currency: string, actualCost: number, modelsCurrent = true): AnalyticsDay => ({
    date, actualCost, currency, requests: 1, tokens: 3, sampledAt: "", modelsCurrent, modelsCheckedOn: date,
    models: [{ model, actualCost, currency, requests: 1, tokens: 3, inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null }],
  });
  const report = summarizeUsage("2026-06-10", [
    { id: 1, name: "Relay", days: [day("2026-06-10", "B", "USD", 1), day("2026-06-09", "A", "USD", 5), day("2026-06-01", "C", "USD", 20)] },
    { id: 2, name: "Relay", days: [day("2026-06-09", "A", "USD", 2), day("2026-06-01", "C", "CNY", 10), day("2026-06-03", "D", "CNY", 100, false)] },
  ]);
  const [today, week, month] = report.periods;
  expect(today.models[0].rows[0]).toMatchObject({ name: "B", amount: 1 });
  expect(week.models[0].rows[0]).toMatchObject({ name: "A", amount: 7 });
  expect(month.models.map(({ currency, rows }) => [currency, rows[0].name, rows[0].amount])).toEqual([["CNY", "C", 10], ["USD", "C", 20]]);
  expect(week.accounts[0].rows.map(({ key, amount }) => [key, amount])).toEqual([["1", 6], ["2", 2]]);
});
