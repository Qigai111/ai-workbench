import { describe, expect, it } from "vitest";
import { accountPatchSchema, safeUrl, subscriptionPatchSchema, taskPatchSchema, taskSchema } from "@/lib/validation";

describe("input validation", () => {
  it("rejects impossible calendar dates and times", () => {
    expect(taskSchema.safeParse({ title: "x", type: "deadline", dueDate: "2026-02-31" }).success).toBe(false);
    expect(taskSchema.safeParse({ title: "x", type: "deadline", dueDate: "2026-11-16", dueTime: "25:00" }).success).toBe(false);
  });

  it("rejects credentials embedded in a site URL", () => {
    expect(() => safeUrl("https://user:password@example.com")).toThrow("不能包含账号");
    expect(safeUrl("https://relay.example/")).toBe("https://relay.example");
  });

  it("does not inject create defaults into partial updates", () => {
    expect(accountPatchSchema.parse({ name: "renamed" })).toEqual({ name: "renamed" });
    expect(subscriptionPatchSchema.parse({ manualUsed: "40/80" })).toEqual({ manualUsed: "40/80" });
    expect(taskPatchSchema.parse({ title: "renamed" })).toEqual({ title: "renamed" });
  });
});
