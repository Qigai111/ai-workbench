import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb } from "@/db/client";
import {
  closeIdentity,
  EMAIL_CODE_COOLDOWN_MS,
  EMAIL_CODE_TTL_MS,
  getLoginAccountSummary,
  issueEmailVerificationCode,
  sessionUser,
  setLogin,
  updateMemberProfile,
  verifyEmailLoginCode,
  verifyUserEmailCode,
} from "@/db/identity";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as emailLoginPost } from "@/app/api/auth/email-login/route";

// Minimal valid 1x1 transparent PNG
const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "aiw-email-verify-"));
  vi.stubEnv("AIW_DATA_DIR", tempDir);
  closeDb();
  closeIdentity();
});

afterEach(() => {
  closeDb();
  closeIdentity();
  rmSync(tempDir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

describe("login email verification and avatar update", () => {
  it("issues 6-digit codes with cooldown, anti-enumeration, single-use login, and expiry checks", async () => {
    const userId = await setLogin("alice", "secret123");
    updateMemberProfile(userId, { notificationEmail: "Alice@Example.com" });

    const t0 = Date.now();

    // Unknown email: returns ok without exposing absence (shouldDeliver = false)
    const unknownIssued = issueEmailVerificationCode({ email: "nobody@example.com", purpose: "login", nowMs: t0 });
    expect(unknownIssued.status).toBe("ok");
    if (unknownIssued.status === "ok") {
      expect(unknownIssued.shouldDeliver).toBe(false);
    }

    // Bound email: issues deliverable 6-digit code
    const issued = issueEmailVerificationCode({ email: "alice@example.com", purpose: "login", nowMs: t0 });
    expect(issued.status).toBe("ok");
    if (issued.status !== "ok") throw new Error("expected ok");
    expect(issued.shouldDeliver).toBe(true);
    expect(issued.code).toMatch(/^\d{6}$/);

    // Cooldown enforced within 60s
    const tooSoon = issueEmailVerificationCode({ email: "alice@example.com", purpose: "login", nowMs: t0 + 10_000 });
    expect(tooSoon.status).toBe("limited");

    // Wrong code fails, valid code logs in & consumes single-use record
    const wrong = verifyEmailLoginCode("alice@example.com", "000000", t0 + 1_000);
    expect(wrong.status).toBe("invalid");

    const ok = verifyEmailLoginCode("alice@example.com", issued.code, t0 + 2_000);
    expect(ok.status).toBe("ok");
    if (ok.status !== "ok") throw new Error("expected login ok");
    expect(ok.userId).toBe(userId);
    expect(sessionUser(ok.token)?.username).toBe("alice");

    // Code cannot be reused
    const replay = verifyEmailLoginCode("alice@example.com", issued.code, t0 + 3_000);
    expect(replay.status).toBe("invalid");

    // Email is now marked verified
    const summary = getLoginAccountSummary(userId);
    expect(summary?.emailVerifiedAt).toBeTruthy();

    // Expired code is rejected
    const tNext = t0 + EMAIL_CODE_COOLDOWN_MS + 5_000;
    const second = issueEmailVerificationCode({ email: "alice@example.com", purpose: "login", nowMs: tNext });
    expect(second.status).toBe("ok");
    if (second.status !== "ok") throw new Error("expected second ok");
    const expired = verifyEmailLoginCode("alice@example.com", second.code, tNext + EMAIL_CODE_TTL_MS + 1);
    expect(expired.status).toBe("invalid");
  });

  it("verifies user email binding and blocks hijacking an email already verified by another account", async () => {
    const u1 = await setLogin("alice", "secret123");
    const u2 = await setLogin("bob", "secret456");
    const t0 = Date.now();

    const issued = issueEmailVerificationCode({ email: "shared@example.com", purpose: "verify", userId: u1, nowMs: t0 });
    expect(issued.status).toBe("ok");
    if (issued.status !== "ok") throw new Error("expected ok");

    const verified = verifyUserEmailCode(u1, "shared@example.com", issued.code, t0 + 1_000);
    expect(verified.status).toBe("ok");
    expect(getLoginAccountSummary(u1)?.notificationEmail).toBe("shared@example.com");
    expect(getLoginAccountSummary(u1)?.emailVerifiedAt).toBeTruthy();

    // Another user cannot verify the same already-verified email
    const conflict = issueEmailVerificationCode({
      email: "shared@example.com",
      purpose: "verify",
      userId: u2,
      nowMs: t0 + EMAIL_CODE_COOLDOWN_MS + 1_000,
    });
    expect(conflict.status).toBe("conflict");
  });

  it("supports updating avatar atomically during password login and email-code login", async () => {
    const userId = await setLogin("alice", "secret123");
    updateMemberProfile(userId, { notificationEmail: "alice@example.com" });

    // Invalid avatar during password login rejects cleanly without saving bad avatar
    const badReq = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "127.0.0.1:3100",
        Origin: "http://127.0.0.1:3100",
      },
      body: JSON.stringify({ username: "alice", password: "secret123", avatarData: "data:image/png;base64,invalid!!!" }),
    });
    const badRes = await loginPost(badReq);
    expect(badRes.status).toBe(400);
    expect(getLoginAccountSummary(userId)?.avatarData).toBeNull();

    // Valid avatar during password login succeeds and updates avatar
    const okReq = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "127.0.0.1:3100",
        Origin: "http://127.0.0.1:3100",
      },
      body: JSON.stringify({ username: "alice", password: "secret123", avatarData: TINY_PNG }),
    });
    const okRes = await loginPost(okReq);
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as { ok: boolean; profile?: { avatarData: string | null } };
    expect(okBody.ok).toBe(true);
    expect(okBody.profile?.avatarData).toBe(TINY_PNG);

    // Email-code login can also clear avatar back to default (avatarData: null)
    const issued = issueEmailVerificationCode({ email: "alice@example.com", purpose: "login" });
    expect(issued.status).toBe("ok");
    if (issued.status !== "ok") throw new Error("expected ok");

    const emailReq = new Request("http://127.0.0.1:3100/api/auth/email-login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "127.0.0.1:3100",
        Origin: "http://127.0.0.1:3100",
      },
      body: JSON.stringify({ email: "alice@example.com", code: issued.code, avatarData: null }),
    });
    const emailRes = await emailLoginPost(emailReq);
    expect(emailRes.status).toBe(200);
    expect(getLoginAccountSummary(userId)?.avatarData).toBeNull();
  });
});
