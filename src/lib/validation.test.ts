import { describe, expect, it } from "vitest";
import { safeUrl, taskSchema } from "@/lib/validation";

describe("input validation", () => {
  it("rejects impossible calendar dates and times", () => {
    expect(taskSchema.safeParse({ title: "x", type: "deadline", dueDate: "2026-02-31" }).success).toBe(false);
    expect(taskSchema.safeParse({ title: "x", type: "deadline", dueDate: "2026-11-16", dueTime: "25:00" }).success).toBe(false);
  });

  it("rejects credentials embedded in a site URL", () => {
    expect(() => safeUrl("https://user:password@example.com")).toThrow("不能包含账号");
    expect(safeUrl("https://relay.example/")).toBe("https://relay.example");
  });
});
