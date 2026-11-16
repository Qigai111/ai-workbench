import { describe, expect, it } from "vitest";
import { localDayStartUnix, todayInTimezone } from "@/lib/time";

describe("timezone helpers", () => {
  it("formats dates in the configured timezone", () => {
    expect(todayInTimezone("Asia/Shanghai")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("converts Shanghai midnight to the previous UTC day at 16:00", () => {
    expect(new Date(localDayStartUnix("2026-11-16", "Asia/Shanghai") * 1000).toISOString()).toBe("2026-11-15T16:00:00.000Z");
  });
});
