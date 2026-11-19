import { describe, expect, it } from "vitest";
import type { AnalyticsDay } from "@/lib/usage-analytics";
import { summarizeModelEfficiency } from "@/lib/usage-efficiency";

type Model = AnalyticsDay["models"][number];

const model = (overrides: Partial<Model> = {}): Model => ({
  model: "example", currency: "USD", tokens: 20, requests: 2, actualCost: 123,
  inputTokens: null, outputTokens: 0, cacheCreationTokens: null, cacheReadTokens: 5, ...overrides,
});

const day = (number: number, models: Model[], overrides: Partial<AnalyticsDay> = {}): AnalyticsDay => ({
  date: `2026-06-${String(number).padStart(2, "0")}`, sampledAt: "", currency: "USD",
  actualCost: null, tokens: null, requests: null, modelsCurrent: true, modelsCheckedOn: "2026-06-07",
  models, ...overrides,
});

describe("model efficiency", () => {
  it("uses paired model rows to calculate ratios of sums and converts fixed-point costs", () => {
    const [result] = summarizeModelEfficiency([
      day(1, [model()]),
      day(2, [model({ tokens: 60, requests: 3, actualCost: 500 })]),
    ]).models;
    expect(result.perRequest).toMatchObject({ value: 16, pairedDays: 2 });
    expect(result.perMillion[0]).toMatchObject({ currency: "USD", pairedDays: 2 });
    expect(result.perMillion[0].value).toBeCloseTo(0.077875);
    expect(summarizeModelEfficiency([day(1, [model()])]).models[0].perMillion[0].value).toBeCloseTo(0.0615);
  });

  it("uses independent samples, excludes the entire row for a zero denominator, and keeps zero numerators", () => {
    const [result] = summarizeModelEfficiency([
      day(1, [model({ tokens: 100, requests: 0, actualCost: 0 })]),
      day(2, [model({ tokens: 0, requests: 2, actualCost: 90_000 })]),
      day(3, [model({ tokens: 40, requests: 2, actualCost: null })]),
      day(4, [model({ tokens: 20, requests: null, actualCost: 120 })]),
    ]).models;
    expect(result.perRequest).toEqual({ value: 10, pairedDays: 2, missingDays: 1, zeroDenominatorDays: 1 });
    expect(result.perMillion[0]).toMatchObject({ pairedDays: 2, missingDays: 1, zeroDenominatorDays: 1 });
    expect(result.perMillion[0].value).toBeCloseTo(0.01);
    expect(summarizeModelEfficiency([day(2, [model({ tokens: 0 })])]).models[0].perRequest.value).toBe(0);
  });

  it("uses the net cost of eligible rows per currency and skips missing or inconsistent currencies", () => {
    const [result] = summarizeModelEfficiency([
      day(1, [model({ actualCost: 300 })]),
      day(2, [model({ actualCost: -100 })]),
      day(3, [model({ currency: "CNY", actualCost: 0 })], { currency: "CNY" }),
      day(4, [model({ currency: "CNY", actualCost: 100_000 })]),
      day(5, [model({ currency: null, actualCost: null })], { currency: null }),
      day(6, [model({ currency: "EUR", actualCost: -10 })], { currency: "EUR" }),
    ]).models;
    expect(result.unpairedCurrencyDays).toBe(2);
    expect(result.perRequest.pairedDays).toBe(6);
    expect(result.perMillion).toMatchObject([
      { currency: "CNY", pairedDays: 1, value: null },
      { currency: "EUR", pairedDays: 1, negativeDays: 1, value: null },
      { currency: "USD", pairedDays: 2, negativeDays: 1 },
    ]);
    expect(result.perMillion[2].value).toBeCloseTo(0.05);
  });

  it("ignores invalidated model rows, does not count model absences as missing fields, and preserves reported components", () => {
    const result = summarizeModelEfficiency([
      day(1, [model({ tokens: null, inputTokens: 3 })]),
      day(2, [model({ model: "other" })]),
      day(3, [model({ cacheReadTokens: null })]),
      day(4, [model({ model: "stale" })], { modelsCurrent: false }),
      day(5, [], { modelsCurrent: false, modelsCheckedOn: null }),
      day(6, []),
    ]);
    expect(result).toMatchObject({ verifiedDays: 4, attemptedDays: 1, uncheckedDays: 1 });
    expect(result.models.map(({ model }) => model)).toEqual(["example", "other"]);
    expect(result.models[0]).toMatchObject({
      reportedDays: 2, tokens: null,
      perRequest: { value: 10, pairedDays: 1, missingDays: 1 },
      perMillion: [{ pairedDays: 1, missingDays: 1 }],
      tokenBreakdown: [
        { field: "inputTokens", value: 3, reported: 1 },
        { field: "outputTokens", value: 0, reported: 2 },
        { field: "cacheCreationTokens", value: null, reported: 0 },
        { field: "cacheReadTokens", value: 5, reported: 1 },
      ],
    });
  });
});
