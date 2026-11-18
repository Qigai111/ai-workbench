import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as signIn } from "@/app/api/auth/login/route";
import { POST as signOut } from "@/app/api/auth/logout/route";
import { GET as overview } from "@/app/api/overview/route";
import { GET as usage } from "@/app/api/usage-analytics/route";
import { PATCH as editTask } from "@/app/api/tasks/[id]/route";
import { GET as syncRequest } from "@/app/api/sync-requests/[id]/route";
import { closeDb } from "@/db/client";
import { closeIdentity, setLogin } from "@/db/identity";
import { createAccount, createTask, queueSyncRequest, updateSettings } from "@/db/repositories";
import { saveUsageScan } from "@/db/usage-analytics";
import { todayInTimezone } from "@/lib/time";
import { ANALYTICS_TIMEZONE } from "@/lib/usage-analytics";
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
  const existing = createAccount({ name: "Owner relay", kind: "relay", adapter: "sub2api" });
  saveUsageScan(existing.id, [{ date: today, requests: 3, tokens: 9, actualCost: 25, currency: "USD" }], today, new Date().toISOString());
  const job = queueSyncRequest(existing.id);
  const ownerTask = createTask({ title: "Owner task", type: "deadline", dueDate: today, weekdays: [], priority: 1, notes: "" });
  expect(await setLogin("owner", password)).toBe(1);
  const guest = await setLogin("guest", password);
  inWorkspace(guest, () => {
    expect(createAccount({ name: "Guest relay", kind: "relay", adapter: "manual" }).id).toBe(existing.id);
    updateSettings({ syncIntervalMinutes: "15" });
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
  expect(guestReport.accounts.map((account: { name: string }) => account.name)).toEqual(["Guest relay"]);
  expect(guestReport.tasks).toEqual([]);
  expect(guestReport.usage.accountCount).toBe(0);
  expect((await usage(request(`/api/usage-analytics?account=${existing.id}&period=day`, { cookie: guestCookie }))).status).toBe(404);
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
