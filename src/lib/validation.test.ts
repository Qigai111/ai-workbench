import { describe, expect, it } from "vitest";
import { accountPatchSchema, isCalendarDate, safeUrl, subscriptionPatchSchema } from "@/lib/validation";

describe("input validation", () => {
  it("rejects impossible calendar dates", () => {
    expect(isCalendarDate("2026-02-31")).toBe(false);
    expect(isCalendarDate("2024-02-29")).toBe(true);
  });

  it("rejects credentials embedded in a site URL", () => {
    expect(() => safeUrl("https://user:password@example.com")).toThrow("不能包含账号");
    expect(safeUrl("https://relay.example/")).toBe("https://relay.example");
  });

  it("does not inject create defaults into partial updates", () => {
    expect(accountPatchSchema.parse({ name: "renamed" })).toEqual({ name: "renamed" });
    expect(subscriptionPatchSchema.parse({ manualUsed: "40/80" })).toEqual({ manualUsed: "40/80" });
  });
});
