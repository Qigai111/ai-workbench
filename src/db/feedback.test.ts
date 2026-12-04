import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createUserFeedback,
  deleteFeedbackByAdmin,
  FeedbackRateLimitError,
  listAllFeedback,
  listUserOwnFeedback,
  MAX_FEEDBACK_PER_HOUR,
  sanitizePagePath,
  updateFeedbackByAdmin,
} from "@/db/feedback";
import { closeIdentity, createUserByAdmin, deleteUserByAdmin, setLogin } from "@/db/identity";

let tempDir = "";
const prevEnv: Record<string, string | undefined> = {};

beforeEach(async () => {
  prevEnv.AIW_DATA_DIR = process.env.AIW_DATA_DIR;
  prevEnv.AIW_MASTER_KEY = process.env.AIW_MASTER_KEY;
  tempDir = mkdtempSync(join(tmpdir(), "aiw-feedback-"));
  process.env.AIW_DATA_DIR = tempDir;
  process.env.AIW_MASTER_KEY = randomBytes(32).toString("base64");
  closeIdentity();
  await setLogin("owner", "owner-pass-123");
});

afterEach(() => {
  closeIdentity();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

describe("user feedback workflow", () => {
  it("sanitizes pagePath to safe relative paths without query strings", () => {
    expect(sanitizePagePath("/discover/news?tab=1#top")).toBe("/discover/news");
    expect(sanitizePagePath("https://evil.example/phish")).toBe("");
    expect(sanitizePagePath("//evil.example/path")).toBe("");
    expect(sanitizePagePath("/ai\n/bad")).toBe("");
    expect(sanitizePagePath("  /settings/admin  ")).toBe("/settings/admin");
  });

  it("supports end-to-end submission, isolation, admin triage, reply, user deletion resilience, and deletion", async () => {
    const alice = await createUserByAdmin({ username: "alice", password: "alice-password-123", teamAlias: "小爱" });
    const bob = await createUserByAdmin({ username: "bob", password: "bob-password-123", teamAlias: "大博" });
    const baseMs = Date.parse("2026-12-04T03:00:00Z");

    const f1 = createUserFeedback(
      {
        userId: alice.id,
        username: alice.username,
        teamAlias: "小爱",
        category: "ux",
        pagePath: "/discover?foo=secret",
        content: "  选型页按钮字号可以稍微大一点\r\n方便手机点击  ",
      },
      baseMs,
    );
    expect(f1).toMatchObject({
      userId: alice.id,
      username: "alice",
      teamAlias: "小爱",
      category: "ux",
      pagePath: "/discover",
      content: "选型页按钮字号可以稍微大一点\n方便手机点击",
      status: "open",
      adminNote: "",
      resolvedAt: null,
    });

    const f2 = createUserFeedback(
      {
        userId: bob.id,
        username: bob.username,
        teamAlias: "大博",
        category: "bug",
        pagePath: "/finance",
        content: "月度账单导出时表格边缘有点挤",
      },
      baseMs + 5_000,
    );

    // User isolation: alice only sees her own feedback.
    expect(listUserOwnFeedback(alice.id).map((item) => item.id)).toEqual([f1.id]);
    expect(listUserOwnFeedback(bob.id).map((item) => item.id)).toEqual([f2.id]);

    // Admin sees both + counts + filtering.
    const all1 = listAllFeedback();
    expect(all1.items.map((item) => item.id)).toEqual([f2.id, f1.id]);
    expect(all1.counts).toEqual({ all: 2, open: 2, in_progress: 0, resolved: 0, dismissed: 0 });
    expect(listAllFeedback({ category: "bug" }).items.map((item) => item.id)).toEqual([f2.id]);

    // Admin resolves f1 with a reply note.
    const resolved = updateFeedbackByAdmin(
      f1.id,
      { status: "resolved", adminNote: "已优化移动端按钮尺寸，请刷新确认。" },
      baseMs + 60_000,
    );
    expect(resolved).toMatchObject({
      id: f1.id,
      status: "resolved",
      adminNote: "已优化移动端按钮尺寸，请刷新确认。",
    });
    expect(resolved?.resolvedAt).toBe(new Date(baseMs + 60_000).toISOString());

    // Alice sees the updated status & admin reply.
    expect(listUserOwnFeedback(alice.id)[0]).toMatchObject({
      status: "resolved",
      adminNote: "已优化移动端按钮尺寸，请刷新确认。",
    });

    // Reopening clears resolvedAt.
    const reopened = updateFeedbackByAdmin(f1.id, { status: "in_progress" }, baseMs + 120_000);
    expect(reopened?.resolvedAt).toBeNull();
    expect(reopened?.status).toBe("in_progress");

    // Open items sort ahead of in_progress items.
    const all2 = listAllFeedback();
    expect(all2.items.map((item) => item.id)).toEqual([f2.id, f1.id]);
    expect(all2.counts).toEqual({ all: 2, open: 1, in_progress: 1, resolved: 0, dismissed: 0 });

    // Deleting member preserves feedback snapshot via ON DELETE SET NULL.
    deleteUserByAdmin(bob.id, "bob");
    const afterDeleteUser = listAllFeedback({ status: "open" });
    expect(afterDeleteUser.items).toHaveLength(1);
    expect(afterDeleteUser.items[0]).toMatchObject({
      id: f2.id,
      userId: null,
      username: "bob",
      teamAlias: "大博",
    });

    // Admin can delete feedback item.
    expect(deleteFeedbackByAdmin(f2.id)).toBe(true);
    expect(deleteFeedbackByAdmin(999999)).toBe(false);
    expect(listAllFeedback().counts.all).toBe(1);
  });

  it("enforces content length and hourly per-user rate limit", async () => {
    const alice = await createUserByAdmin({ username: "alice", password: "alice-password-123" });
    const baseMs = Date.parse("2026-12-04T04:00:00Z");

    expect(() =>
      createUserFeedback({ userId: alice.id, username: "alice", category: "ux", content: "ab" }, baseMs),
    ).toThrow(/至少需要/);

    for (let i = 0; i < MAX_FEEDBACK_PER_HOUR; i += 1) {
      createUserFeedback(
        { userId: alice.id, username: "alice", category: "feature", content: `建议第 ${i + 1} 条` },
        baseMs + i * 1_000,
      );
    }

    expect(() =>
      createUserFeedback(
        { userId: alice.id, username: "alice", category: "feature", content: "超过限制的一条" },
        baseMs + MAX_FEEDBACK_PER_HOUR * 1_000,
      ),
    ).toThrow(FeedbackRateLimitError);

    // After 1 hour, user can submit again.
    const allowedLater = createUserFeedback(
      { userId: alice.id, username: "alice", category: "other", content: "一小时后的新反馈" },
      baseMs + 3_600_000 + 1_000,
    );
    expect(allowedLater.id).toBeGreaterThan(MAX_FEEDBACK_PER_HOUR);
  });
});
