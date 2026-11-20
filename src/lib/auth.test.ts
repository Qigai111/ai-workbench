import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as signIn } from "@/app/api/auth/login/route";
import { POST as signOut } from "@/app/api/auth/logout/route";
import { GET as overview } from "@/app/api/overview/route";
import { GET as usage } from "@/app/api/usage-analytics/route";
import { GET as teamUsage } from "@/app/api/team-usage/route";
import { PATCH as editTask } from "@/app/api/tasks/[id]/route";
import { GET as syncRequest } from "@/app/api/sync-requests/[id]/route";
import { closeDb } from "@/db/client";
import { closeIdentity, setLogin } from "@/db/identity";
import { createAccount, createTask, queueSyncRequest, updateSettings } from "@/db/repositories";
import { saveUsageScan } from "@/db/usage-analytics";
import { todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE, shiftUsageDate, usageRange } from "@/lib/usage-analytics";
import { inWorkspace } from "@/lib/workspace";

const origin = "http://127.0.0.1:3100";
const password = "fixture-only-password";
let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "aiw-auth-"));
  vi.stubEnv("AIW_DATA_DIR", directory);
});

afterEach(() => {
  closeIdentity();
  closeDb();
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

function request(path: string, options: { method?: string; cookie?: string; body?: object; origin?: string } = {}) {
  return new Request(origin + path, { method: options.method, headers: { host: "127.0.0.1:3100", origin: options.origin ?? origin,
    cookie: options.cookie ?? "", "content-type": "application/json" }, body: options.body ? JSON.stringify(options.body) : undefined });
}

async function cookieFor(username: string) {
  const response = await signIn(request("/api/auth/login", { method: "POST", body: { username, password } }));
  expect(response.status).toBe(200);
  const header = response.headers.get("set-cookie")!;
  expect(header).toContain("HttpOnly");
  expect(header).toContain("SameSite=lax");
  return header.split(";")[0];
}

it("keeps existing data for the first login and isolates same-numbered records in separate workspaces", async () => {
  const today = todayInTimezone(ANALYTICS_TIMEZONE);
  const outsidePeriod = shiftUsageDate(today, -50);
  const existing = createAccount({ name: "Owner relay", kind: "relay", adapter: "sub2api" });
  saveUsageScan(existing.id, [{ date: today, requests: 3, tokens: 9, actualCost: 25, currency: "USD" }], today, new Date().toISOString());
  const job = queueSyncRequest(existing.id);
  const ownerTask = createTask({ title: "Owner task", type: "deadline", dueDate: today, weekdays: [], priority: 1, notes: "" });
  expect(await setLogin("owner", password)).toBe(1);
  const guest = await setLogin("guest", password);
  const idle = await setLogin("idle", password);
  const noUsage = await setLogin("no-usage", password);
  expect(idle).toBeGreaterThan(guest);
  expect(noUsage).toBeGreaterThan(idle);
  inWorkspace(guest, () => {
    const guestAccount = createAccount({ name: "Guest relay", kind: "relay", adapter: "sub2api" });
    expect(guestAccount.id).toBe(existing.id);
    saveUsageScan(guestAccount.id, [
      { date: today, requests: 4, tokens: 16, actualCost: 250, currency: "CNY" },
      { date: outsidePeriod, requests: null, tokens: 0, actualCost: null, currency: "USD" },
    ], today, new Date().toISOString());
    const secondary = createAccount({ name: "Guest USD relay", kind: "relay", adapter: "sub2api" });
    saveUsageScan(secondary.id, [{ date: today, requests: 1, tokens: 7, actualCost: 75, currency: "USD" }], today, new Date().toISOString());
    const additional = createAccount({ name: "Guest CNY relay", kind: "relay", adapter: "sub2api" });
    saveUsageScan(additional.id, [{ date: today, requests: null, tokens: 0, actualCost: 25, currency: "CNY" }], today, new Date().toISOString());
    updateSettings({ syncIntervalMinutes: "15" });
  });
  inWorkspace(idle, () => {
    const idleAccount = createAccount({ name: "Idle user relay", kind: "relay", adapter: "sub2api" });
    saveUsageScan(idleAccount.id, [
      { date: today, requests: 0, tokens: 0, actualCost: 0, currency: "USD" },
      { date: outsidePeriod, requests: null, tokens: null, actualCost: null, currency: "USD" },
    ], today, new Date().toISOString());
  });
  const [ownerCookie, guestCookie] = await Promise.all([cookieFor("owner"), cookieFor("guest")]);
  const forged = `aiw_session=${randomBytes(32).toString("base64url")}`;
  expect((await overview(request("/api/overview"))).status).toBe(401);
  expect((await overview(request("/api/overview", { cookie: forged }))).status).toBe(401);
  const [ownerReport, guestReport] = await Promise.all([ownerCookie, guestCookie].map(async (cookie) => {
    const response = await overview(request("/api/overview", { cookie }));
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    return response.json();
  }));
  expect(ownerReport.accounts.map((account: { name: string }) => account.name)).toEqual(["Owner relay"]);
  expect(ownerReport.usage.periods[0]).toMatchObject({ costs: [["USD", 25]], requests: 3, tokens: 9 });
  expect(guestReport.accounts.map((account: { name: string }) => account.name)).toEqual(["Guest relay", "Guest USD relay", "Guest CNY relay"]);
  expect(guestReport.tasks).toEqual([]);
  expect(guestReport.usage.accountCount).toBe(3);
  expect((await teamUsage(request("/api/team-usage"))).status).toBe(401);
  const leaderboard = await teamUsage(request("/api/team-usage?period=month", { cookie: guestCookie }));
  expect(leaderboard.headers.get("cache-control")).toBe("private, no-store");
  const teamReport = await leaderboard.json();
  expect(teamReport).toMatchObject({ start: `${today.slice(0, 7)}-01`, end: today });
  expect(teamReport.users).toEqual([
    { username: "owner", requests: 3, requestDays: 1, tokens: 9, tokenDays: 1, costs: [{ currency: "USD", amount: 25, days: 1 }] },
    { username: "guest", requests: 5, requestDays: 1, tokens: 23, tokenDays: 1, costs: [{ currency: "CNY", amount: 275, days: 1 }, { currency: "USD", amount: 75, days: 1 }] },
    { username: "idle", requests: 0, requestDays: 1, tokens: 0, tokenDays: 1, costs: [{ currency: "USD", amount: 0, days: 1 }] },
    { username: "no-usage", requests: null, requestDays: 0, tokens: null, tokenDays: 0, costs: [] },
  ]);
  expect(JSON.stringify(teamReport)).not.toContain("Guest relay");
  expect(JSON.stringify(teamReport)).not.toContain("Owner relay");
  const aggregate = await (await teamUsage(request("/api/team-usage?period=day", { cookie: ownerCookie }))).json();
  expect(aggregate.users).toEqual([
    { username: "owner", requests: 3, requestDays: 1, tokens: 9, tokenDays: 1, costs: [{ currency: "USD", amount: 25, days: 1 }] },
    { username: "guest", requests: 5, requestDays: 1, tokens: 23, tokenDays: 1, costs: [{ currency: "CNY", amount: 275, days: 1 }, { currency: "USD", amount: 75, days: 1 }] },
    { username: "idle", requests: 0, requestDays: 1, tokens: 0, tokenDays: 1, costs: [{ currency: "USD", amount: 0, days: 1 }] },
    { username: "no-usage", requests: null, requestDays: 0, tokens: null, tokenDays: 0, costs: [] },
  ]);
  const weekly = await (await teamUsage(request("/api/team-usage?period=week", { cookie: guestCookie }))).json();
  expect(weekly).toMatchObject({ period: "week", ...usageRange("week", today, today) });
  expect(weekly.users[1]).toMatchObject({ username: "guest", requests: 5, tokens: 23 });
  const fallback = await (await teamUsage(request("/api/team-usage?period=constructor", { cookie: ownerCookie }))).json();
  expect(fallback).toMatchObject({ error: "统计周期无效" });
  expect((await teamUsage(request("/api/team-usage?period=constructor", { cookie: ownerCookie }))).status).toBe(400);
  const privateUsage = await usage(request(`/api/usage-analytics?account=${existing.id}&period=day`, { cookie: guestCookie }));
  expect(privateUsage.status).toBe(200);
  expect((await privateUsage.json()).days).toMatchObject([{ requests: 4, tokens: 16, actualCost: 250, currency: "CNY" }]);
  expect((await syncRequest(request(`/api/sync-requests/${job}`, { cookie: guestCookie }), { params: Promise.resolve({ id: String(job) }) })).status).toBe(404);
  expect((await editTask(request(`/api/tasks/${ownerTask.id}`, { method: "PATCH", cookie: guestCookie, body: { title: "Different" } }),
    { params: Promise.resolve({ id: String(ownerTask.id) }) })).status).toBe(404);
});

it("rejects cross-origin login and logout, revokes sessions on logout and password reset", async () => {
  await setLogin("owner", password);
  expect((await signIn(request("/api/auth/login", { method: "POST", origin: "https://example.com", body: { username: "owner", password } }))).status).toBe(403);
  const cookie = await cookieFor("owner");
  expect((await signOut(request("/api/auth/logout", { method: "POST", origin: "https://example.com", cookie }))).status).toBe(403);
  expect((await signOut(request("/api/auth/logout", { method: "POST", cookie }))).status).toBe(303);
  expect((await overview(request("/api/overview", { cookie }))).status).toBe(401);
  const newer = await cookieFor("owner");
  await setLogin("owner", "fixture-new-password", true);
  expect((await overview(request("/api/overview", { cookie: newer }))).status).toBe(401);
});

it("limits repeated login failures before performing another password check", async () => {
  await setLogin("owner", password);
  const attempts = await Promise.all(Array.from({ length: 9 }, () => signIn(request("/api/auth/login", {
    method: "POST", body: { username: "owner", password: "incorrect-fixture-password" },
  }))));
  expect(attempts.map((response) => response.status).sort()).toEqual([...Array(8).fill(401), 429]);
  expect(attempts.every((response) => !response.headers.has("set-cookie"))).toBe(true);
});
