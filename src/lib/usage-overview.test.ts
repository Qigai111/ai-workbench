import { expect, it } from "vitest";
import type { AnalyticsDay } from "@/lib/usage-analytics";
import { summarizeUsage } from "@/lib/usage-overview";
import { previousCalendarMonth, summarizeCoverage } from "@/lib/usage-coverage";

const createdDate = "2026-05-01";

it("keeps currency and month boundaries separate, and never turns gaps into zeros", () => {
  const base: AnalyticsDay = { date: "2026-06-01", currency: "USD", actualCost: 0, requests: 0, tokens: 0, sampledAt: "", modelsCurrent: true, modelsCheckedOn: "2026-06-01", models: [] };
  const summary = summarizeUsage("2026-06-02", [{ id: 1, name: "One", createdDate, days: [{ ...base, date: "2026-05-31", actualCost: 400 }, base] }, { id: 2, name: "Two", createdDate, days: [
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
  expect(month.coverage).toMatchObject({ slots: 4, reported: 3, priced: 2, verified: 2, complete: false });
});

it("ranks checked models across accounts by requests, tokens or same-currency cost", () => {
  const day = (date: string, model: string, currency: string, actualCost: number, modelsCurrent = true): AnalyticsDay => ({
    date, actualCost, currency, requests: 1, tokens: 3, sampledAt: "", modelsCurrent, modelsCheckedOn: date,
    models: [{ model, actualCost, currency, requests: 1, tokens: 3, inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null }],
  });
  const report = summarizeUsage("2026-06-10", [
    { id: 1, name: "Relay", createdDate, days: [day("2026-06-10", "B", "USD", 1), day("2026-06-09", "A", "USD", 5), day("2026-06-01", "C", "USD", 20)] },
    { id: 2, name: "Relay", createdDate, days: [day("2026-06-09", "A", "USD", 2), day("2026-06-01", "C", "CNY", 10), day("2026-06-03", "D", "CNY", 100, false)] },
  ]);
  const [today, week, month] = report.periods;
  expect(today.models[0].rows[0]).toMatchObject({ name: "B", amount: 1 });
  expect(week.models[0].rows[0]).toMatchObject({ name: "A", amount: 7 });
  expect(month.models.map(({ currency, rows }) => [currency, rows[0].name, rows[0].amount])).toEqual([["CNY", "C", 10], ["USD", "C", 20]]);
  expect(week.accounts[0].rows.map(({ key, amount }) => [key, amount])).toEqual([["1", 6], ["2", 2]]);
  expect(week.modelUsage.requests.map(({ name, amount }) => [name, amount])).toEqual([["A", 2], ["B", 1]]);
  expect(month.modelUsage.tokens.map(({ name, amount }) => [name, amount])).toEqual([["A", 6], ["C", 6], ["B", 3]]);
});

it("distinguishes missing dates, explicit zeros, stale models, unreconciled metrics and missing amounts", () => {
  const day: AnalyticsDay = { date: "2026-06-02", currency: "USD", actualCost: 0, requests: 0, tokens: 0, sampledAt: "", modelsCurrent: true, modelsCheckedOn: null, models: [] };
  const model = { model: "A", currency: "CNY", actualCost: 99, requests: 1, tokens: null,
    inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null };
  const accounts = [{ id: 1, name: "Relay", createdDate: "2026-06-03", days: [day,
    { ...day, date: "2026-06-04", modelsCurrent: false, actualCost: null, models: [model] },
    { ...day, date: "2026-06-05", actualCost: 99, requests: 1, tokens: 3, models: [model] },
    { ...day, date: "2026-06-06", models: [{ ...model, model: "Free", currency: "USD", actualCost: 0, requests: 0, tokens: null }] },
  ] }];
  expect(summarizeCoverage(accounts, "2026-06-01", "2026-06-06")).toEqual({
    slots: 6, tracked: 5, reported: 4, priced: 3, verified: 3, reconciled: { requests: 3, tokens: 1, actualCost: 2 }, complete: false,
    gaps: [{ id: 1, name: "Relay", issues: { beforeTracking: ["2026-06-01"], missingDay: ["2026-06-03"],
      missingCost: ["2026-06-04"], unverifiedModels: ["2026-06-04"], tokens: ["2026-06-05", "2026-06-06"], actualCost: ["2026-06-05"] } }],
  });
  const { modelUsage, models } = summarizeUsage("2026-06-06", accounts).periods[2];
  expect(modelUsage.tokens).toEqual([]);
  expect(modelUsage.requests.map(({ name, amount }) => [name, amount])).toEqual([["A", 1], ["Free", 0]]);
  expect(models).toMatchObject([{ currency: "USD", rows: [{ name: "Free", amount: 0 }] }]);
});

it("audits the entire previous Beijing calendar month across year and leap-day boundaries", () => {
  expect(previousCalendarMonth("2026-01-03")).toEqual({ start: "2025-12-01", end: "2025-12-31" });
  const report = summarizeUsage("2024-03-01", [{ id: 1, name: "Relay", createdDate: "2024-02-29", days: [] }]);
  expect(report.previousMonth).toMatchObject({ start: "2024-02-01", end: "2024-02-29",
    coverage: { slots: 29, tracked: 1, reported: 0, complete: false } });
  const quietDay: AnalyticsDay = { date: "2024-02-29", currency: "USD", actualCost: 0, requests: 0, tokens: 0, sampledAt: "", modelsCurrent: true, modelsCheckedOn: null, models: [] };
  expect(summarizeCoverage([{ id: 1, name: "Relay", createdDate: "2024-02-29", days: [quietDay] }], quietDay.date, quietDay.date).complete).toBe(true);
  expect(summarizeCoverage([], quietDay.date, quietDay.date).complete).toBe(false);
});

it("counts missing days after an earliest backfill outside the loaded interval", () => {
  const result = summarizeCoverage([{ id: 1, name: "Relay", createdDate: "2026-06-01", firstDate: "2026-04-15", days: [] }], "2026-05-01", "2026-05-02");
  expect(result).toMatchObject({ tracked: 2, gaps: [{ issues: { missingDay: ["2026-05-01", "2026-05-02"] } }] });
  expect(result.gaps[0].issues.beforeTracking).toBeUndefined();
});
