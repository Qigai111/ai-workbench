import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { closeIdentity, getTodayChampion, setLogin, updateMemberProfile } from "@/db/identity";
import { createSharedQuotaPool, issueSharedQuotaToken, recordSharedQuotaReport } from "@/db/shared-quota";
import { BUCKET_MS } from "@/lib/shared-quota";
import {
  beginSyncRun,
  claimSyncRequest,
  createAccount,
  latestSyncRequest,
  pruneSyncHistory,
  queueSyncRequest,
  recentSyncRuns,
  updateSettings,
} from "@/db/repositories";
import { createWorkerLoop } from "@/lib/sync/worker-loop";
import { checkAndNotifyDailyChampion } from "@/lib/sync/daily-champion";
import { saveUsageScan } from "@/db/usage-analytics";
import * as email from "@/lib/email";
import { inWorkspace, workspaceId } from "@/lib/workspace";

let dir: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "aiw-worker-loop-"));
  vi.stubEnv("AIW_DATA_DIR", dir);
  vi.stubEnv("AIW_MASTER_KEY", randomBytes(32).toString("base64"));
  await setLogin("owner", "fixture-password-only");
  await setLogin("member", "fixture-password-only");
  await setLogin("unused", "fixture-password-only");
});

afterEach(() => {
  closeDb();
  closeIdentity();
  rmSync(dir, { recursive: true, force: true });
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Worker loop reliability, ordering, recovery, and pruning", () => {
  it("sends champion mail to the member's configured mailbox and skips members without one", async () => {
    const send = vi.spyOn(email, "sendChampionNotification").mockResolvedValue(undefined);
    const date = "2026-12-05";
    const followingDate = "2026-12-06";
    const origin = "https://workbench.example.test";
    updateMemberProfile(2, { notificationEmail: "winner@example.test" });

    inWorkspace(1, () => {
      const account = createAccount({ name: "First champion", kind: "relay", adapter: "sub2api" });
      saveUsageScan(account.id, [{ date, tokens: 100, requests: 1, actualCost: null, currency: null }], date, new Date().toISOString());
    });
    inWorkspace(2, () => {
      const account = createAccount({ name: "Next champion", kind: "relay", adapter: "sub2api" });
      saveUsageScan(account.id, [{ date: followingDate, tokens: 200, requests: 1, actualCost: null, currency: null }], followingDate, new Date().toISOString());
    });

    vi.setSystemTime(new Date(`${date}T15:50:00Z`));
    await checkAndNotifyDailyChampion("Asia/Shanghai", origin);
    expect(getTodayChampion(date)?.userId).toBe(1);
    expect(send).not.toHaveBeenCalled();

    vi.setSystemTime(new Date(`${followingDate}T15:50:00Z`));
    await checkAndNotifyDailyChampion("Asia/Shanghai", origin);
    await checkAndNotifyDailyChampion("Asia/Shanghai", origin);
    expect(send).toHaveBeenCalledExactlyOnceWith("winner@example.test", "成员 02", `${origin}/team`);
  });

  it("includes Gemini synced tokens in daily champion ranking and breaks token ties by requests", async () => {
    const send = vi.spyOn(email, "sendChampionNotification").mockResolvedValue(undefined);
    const date = "2026-12-05";
    const origin = "https://workbench.example.test";
    const sampledAt = `${date}T12:00:00.000Z`;
    const sampledMs = Date.parse(sampledAt);
    const bucketStartMs = Math.floor(sampledMs / BUCKET_MS) * BUCKET_MS;
    vi.setSystemTime(new Date(sampledMs));

    updateMemberProfile(2, { notificationEmail: "float@example.test" });

    // User 1 has 80M API relay tokens + 110M Gemini tokens = 190M total
    inWorkspace(1, () => {
      const account = createAccount({ name: "Relay", kind: "relay", adapter: "sub2api" });
      saveUsageScan(account.id, [{ date, tokens: 80_000_000, requests: 300, actualCost: null, currency: null }], date, sampledAt);
    });
    const poolId = createSharedQuotaPool(1, { name: "Gemini", memberUserIds: [2] });
    const u1Tok = issueSharedQuotaToken(1, poolId, sampledMs).token;
    const u2Tok = issueSharedQuotaToken(2, poolId, sampledMs).token;
    recordSharedQuotaReport(u1Tok, {
      version: 1,
      deviceId: "u1-dev",
      sampledAt,
      quota: [],
      buckets: [{
        bucketStartMs,
        modelPool: "gemini",
        model: "Gemini 4 Neon",
        requests: 500,
        inputTokens: 100_000_000,
        cacheReadTokens: 0,
        outputTokens: 10_000_000,
        costUsd: 100,
      }],
    }, sampledMs);

    // User 2 has 0 API relay tokens + 200M Gemini tokens = 200M total -> MUST win!
    recordSharedQuotaReport(u2Tok, {
      version: 1,
      deviceId: "u2-dev",
      sampledAt,
      quota: [],
      buckets: [{
        bucketStartMs,
        modelPool: "gemini",
        model: "Gemini 4 Neon",
        requests: 900,
        inputTokens: 190_000_000,
        cacheReadTokens: 0,
        outputTokens: 10_000_000,
        costUsd: 150,
      }],
    }, sampledMs);

    vi.setSystemTime(new Date(`${date}T15:50:00Z`));
    await checkAndNotifyDailyChampion("Asia/Shanghai", origin);
    expect(getTodayChampion(date)?.userId).toBe(2);
    expect(send).toHaveBeenCalledExactlyOnceWith("float@example.test", "成员 02", `${origin}/team`);

    // Tie-break check on next day: equal tokens (1000 each), user 2 has more requests -> user 2 wins
    const nextDate = "2026-12-06";
    inWorkspace(1, () => {
      const account = createAccount({ name: "Relay2", kind: "relay", adapter: "sub2api" });
      saveUsageScan(account.id, [{ date: nextDate, tokens: 1000, requests: 5, actualCost: null, currency: null }], nextDate, `${nextDate}T12:00:00.000Z`);
    });
    inWorkspace(2, () => {
      const account = createAccount({ name: "Relay3", kind: "relay", adapter: "sub2api" });
      saveUsageScan(account.id, [{ date: nextDate, tokens: 1000, requests: 12, actualCost: null, currency: null }], nextDate, `${nextDate}T12:00:00.000Z`);
    });
    vi.setSystemTime(new Date(`${nextDate}T15:50:00Z`));
    await checkAndNotifyDailyChampion("Asia/Shanghai", origin);
    expect(getTodayChampion(nextDate)?.userId).toBe(2);
  });

  it("drains manual requests across all workspaces before automatic syncs, skips uninitialized workspaces, and recovers interrupted runs", async () => {
    const ownerAccount = inWorkspace(1, () => createAccount({ name: "Owner", kind: "relay", adapter: "newapi", baseUrl: "https://a.example", credential: "secret-a" }));
    const memberAccount = inWorkspace(2, () => createAccount({ name: "Member", kind: "relay", adapter: "newapi", baseUrl: "https://b.example", credential: "secret-b" }));
    const memberReq = inWorkspace(2, () => queueSyncRequest(memberAccount.id));

    // Simulate an interrupted sync_run and sync_request from a previous crashed worker.
    const stuckRunId = inWorkspace(1, () => beginSyncRun(ownerAccount.id, "worker"));
    const stuckReqId = inWorkspace(1, () => {
      const id = queueSyncRequest(ownerAccount.id);
      expect(claimSyncRequest(id)).toBe(true);
      return id;
    });

    const events: string[] = [];
    const loop = createWorkerLoop({
      sync: async (accountId, trigger) => {
        events.push(`w${workspaceId()}:${accountId}:${trigger}`);
        return { status: "ok", message: "ok" };
      },
      now: () => 1_700_000_000_000,
    });

    await loop.tick();

    // Workspace 3 ("unused") must NOT have been initialized.
    expect(existsSync(join(dir, "workspaces", "3", "workbench.db"))).toBe(false);

    // Interrupted sync_run was marked error; interrupted sync_request was requeued and finished.
    const runs = inWorkspace(1, () => recentSyncRuns(ownerAccount.id));
    expect(runs.find((r) => r.id === stuckRunId)).toMatchObject({ status: "error", errorMessage: "上次同步进程中断" });
    expect(inWorkspace(1, () => latestSyncRequest(stuckReqId))).toMatchObject({ status: "done" });
    expect(inWorkspace(2, () => latestSyncRequest(memberReq))).toMatchObject({ status: "done" });

    // Manual requests from workspace 1 AND workspace 2 ran BEFORE any automatic worker sync!
    expect(events).toEqual([
      `w1:${ownerAccount.id}:manual`,
      `w2:${memberAccount.id}:manual`,
    ]);
  });

  it("finalizes a sync request as error if sync throws an uncaught exception", async () => {
    const account = inWorkspace(1, () => createAccount({ name: "Crash", kind: "relay", adapter: "newapi", baseUrl: "https://a.example", credential: "secret-a" }));
    const reqId = inWorkspace(1, () => queueSyncRequest(account.id));
    const errors: unknown[] = [];

    const loop = createWorkerLoop({
      sync: async () => { throw new Error("unexpected boom"); },
      onError: (_msg, err) => errors.push(err),
    });

    await loop.tick();
    expect(errors).toHaveLength(1);
    expect(inWorkspace(1, () => latestSyncRequest(reqId))).toMatchObject({ status: "error", result_message: "同步任务异常中断" });
  });

  it("applies a shortened syncIntervalMinutes immediately on the next tick", async () => {
    const account = inWorkspace(1, () => {
      updateSettings({ syncIntervalMinutes: "60" });
      return createAccount({ name: "Interval", kind: "relay", adapter: "newapi", baseUrl: "https://a.example", credential: "secret-a" });
    });

    let clock = 1_700_000_000_000;
    let calls = 0;
    const loop = createWorkerLoop({
      sync: async () => { calls++; return { status: "ok", message: "ok" }; },
      now: () => clock,
    });

    await loop.tick();
    expect(calls).toBe(1);

    // Advance 2 minutes: still under 60 min -> no sync.
    clock += 2 * 60_000;
    await loop.tick();
    expect(calls).toBe(1);

    // Lower syncIntervalMinutes to 1 minute -> immediately due!
    inWorkspace(1, () => updateSettings({ syncIntervalMinutes: "1" }));
    await loop.tick();
    expect(calls).toBe(2);
    expect(account.id).toBeGreaterThan(0);
  });

  it("prunes stale sync_requests, old sync_runs beyond latest 20, and old usage_samples while keeping latest baseline", () => {
    const account = inWorkspace(1, () => createAccount({ name: "Prune", kind: "relay", adapter: "newapi", baseUrl: "https://a.example", credential: "secret-a" }));
    const nowMs = Date.parse("2026-11-30T00:00:00Z");
    const oldIso = "2026-10-01T00:00:00.000Z";
    const recentIso = "2026-11-28T00:00:00.000Z";

    inWorkspace(1, () => {
      const db = getDb();
      db.prepare("INSERT INTO sync_requests(account_id, requested_at, status, finished_at) VALUES (?, ?, 'done', ?)").run(account.id, oldIso, oldIso);
      db.prepare("INSERT INTO sync_requests(account_id, requested_at, status, finished_at) VALUES (?, ?, 'done', ?)").run(account.id, recentIso, recentIso);
      for (let i = 0; i < 25; i++) {
        db.prepare("INSERT INTO sync_runs(account_id, trigger, started_at, finished_at, status) VALUES (?, 'worker', ?, ?, 'ok')").run(account.id, oldIso, oldIso);
      }
      db.prepare("INSERT INTO usage_samples(account_id, sampled_at, balance_quota, used_quota) VALUES (?, ?, 100, 10)").run(account.id, oldIso);
      db.prepare("INSERT INTO usage_samples(account_id, sampled_at, balance_quota, used_quota) VALUES (?, ?, 90, 20)").run(account.id, "2026-10-02T00:00:00.000Z");

      pruneSyncHistory(nowMs);

      expect(db.prepare("SELECT COUNT(*) AS n FROM sync_requests WHERE account_id = ?").get(account.id)?.n).toBe(1);
      expect(db.prepare("SELECT COUNT(*) AS n FROM sync_runs WHERE account_id = ?").get(account.id)?.n).toBe(20);
      // Even though all usage_samples were older than 14 days, the latest sample per account is retained!
      expect(db.prepare("SELECT COUNT(*) AS n FROM usage_samples WHERE account_id = ?").get(account.id)?.n).toBe(1);
      expect(db.prepare("SELECT balance_quota FROM usage_samples WHERE account_id = ?").get(account.id)?.balance_quota).toBe(90);
    });
  });
});
