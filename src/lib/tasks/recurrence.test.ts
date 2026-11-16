import { describe, expect, it } from "vitest";
import { datesInRange, weekdayForDate, weeklyOccurrences } from "@/lib/tasks/recurrence";

describe("weekly task occurrence dates", () => {
  it("uses Monday=1 through Sunday=7", () => {
    expect(weekdayForDate("2026-11-16")).toBe(1);
    expect(weekdayForDate("2026-11-22")).toBe(7);
  });

  it("expands selected weekdays inclusively", () => {
    expect(weeklyOccurrences([1, 3, 5], "2026-11-16", "2026-11-22")).toEqual([
      "2026-11-16", "2026-11-18", "2026-11-20",
    ]);
  });

  it("handles calendar boundaries without local machine timezone", () => {
    expect(datesInRange("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02",
    ]);
  });
});
