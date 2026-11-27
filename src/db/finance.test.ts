import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { readMonthBill, saveCashEntry, setMonthlyBudget } from "@/db/finance";
import { archiveSubscription, createAccount, createSubscription, updateSubscription } from "@/db/repositories";
import { readTeamUsage } from "@/db/team-usage";
import { saveUsageScan } from "@/db/usage-analytics";
import { minorToCost, parseMinor } from "@/lib/finance";
import { usageDates } from "@/lib/usage-analytics";

let directory: string;
const plan = { name: "Coding", accountId: null, priceMinor: 3000, currency: "USD", billingCycle: "monthly", renewDate: null,
  autoRenew: true, manualUsed: "", notes: "" };
const cost = minorToCost;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "aiw-finance-"));
  vi.stubEnv("AIW_DATA_DIR", directory);
  vi.setSystemTime(new Date("2026-10-31T16:00:00Z"));
});

afterEach(() => {
  closeDb();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

it("keeps historical prices and scope across edits, expires a stopped plan, and preserves archived history", () => {
  const sub = createSubscription(plan);
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  updateSubscription(sub.id, { currency: "CNY", priceMinor: 3100, autoRenew: false, renewDate: "2026-12-04" });
  vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
  archiveSubscription(sub.id);
  expect(readMonthBill("2026-11", "2026-12-08").currencies).toMatchObject([{ currency: "USD", subscriptions: cost(3000) }]);
  expect(readMonthBill("2026-12", "2026-12-08").currencies).toMatchObject([{ currency: "CNY", subscriptions: cost(400) }]);
  expect(readMonthBill("2026-10", "2026-12-08").currencies).toEqual([]);
  expect(getDb().prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});

it("separates charges and payment cash flow, excludes known included usage and preserves known zero", () => {
  const included = createAccount({ name: "Included", kind: "relay", adapter: "sub2api" });
  const standalone = createAccount({ name: "API", kind: "relay", adapter: "sub2api" });
  const start = "2026-11-01", end = "2026-11-03";
  const rows = usageDates(start, end).map((date) => ({ date, requests: null, tokens: null, currency: "USD", actualCost: cost(150) }));
  saveUsageScan(included.id, rows, end, new Date().toISOString());
  saveUsageScan(standalone.id, rows.map((row) => ({ ...row, actualCost: 0, currency: "CNY" })), end, new Date().toISOString());
  createSubscription({ ...plan, includedAccountId: included.id });
  saveCashEntry({ title: "Wallet", paidOn: start, kind: "topup", currency: "USD", amountMinor: 10000 });
  saveCashEntry({ title: "Wallet refund", paidOn: end, kind: "refund", currency: "USD", amountMinor: 1000 });
  setMonthlyBudget("2026-11", "USD", 350);
  const bill = readMonthBill("2026-11", end);
  expect(bill.currencies).toMatchObject([
    { currency: "CNY", api: 0, cost: 0, cash: null, partial: false },
    { currency: "USD", api: null, subscriptions: cost(300), cost: cost(300), cash: cost(9000), remaining: cost(50), state: "near" },
  ]);
  expect(bill.rows.map(({ title }) => title)).not.toContain("Included");
});

it("does not infer amounts from incomplete or missing sources, even when budget is set", () => {
  const api = createAccount({ name: "Partially synced", kind: "relay", adapter: "sub2api" });
  saveUsageScan(api.id, [{ date: "2026-11-01", requests: 1, tokens: 2, currency: "USD", actualCost: cost(200) },
    { date: "2026-11-02", requests: 0, tokens: 0, currency: null, actualCost: null }], "2026-11-02", new Date().toISOString());
  createSubscription({ ...plan, billingCycle: "custom", currency: "CNY" });
  createSubscription({ ...plan, currency: "" });
  setMonthlyBudget("2026-11", "USD", 1000);
  const bill = readMonthBill("2026-11", "2026-11-03");
  expect(bill.currencies).toMatchObject([{ currency: "CNY", cost: null, partial: true }, { currency: "USD", cost: cost(200), partial: true, remaining: null, state: "unknown" }]);
  expect(bill.rows).toContainEqual(expect.objectContaining({ title: "Partially synced", currency: null, amount: null, dates: ["2026-11-02", "2026-11-03"] }));
  setMonthlyBudget("2026-11", "USD", 100);
  expect(readMonthBill("2026-11", "2026-11-03").currencies[1]).toMatchObject({ state: "over", remaining: null });
  expect(parseMinor("12.30")).toBe(1230);
  expect(() => parseMinor("12.301")).toThrow();
});

it("reports a bundled API account's usage while counting only its confirmed subscription cost in the team total", () => {
  const account = createAccount({ name: "Bundled", kind: "relay", adapter: "sub2api" });
  const day = "2026-11-01";
  createSubscription({ ...plan, includedAccountId: account.id });
  saveUsageScan(account.id, [{ date: day, requests: 3, tokens: 100, currency: "USD", actualCost: cost(150) }], day, new Date().toISOString());
  expect(readTeamUsage(day, day)).toMatchObject({ requests: 3, tokens: 100,
    costs: [{ currency: "USD", apiCost: null, knownTotal: cost(100), isPartial: false }] });
});

it("marks team totals partial when one account has no daily row", () => {
  const active = createAccount({ name: "Reporting", kind: "relay", adapter: "sub2api" });
  createAccount({ name: "Missing", kind: "relay", adapter: "sub2api" });
  const day = "2026-11-01";
  saveUsageScan(active.id, [{ date: day, requests: 0, tokens: 0, actualCost: 0, currency: "USD" }], day, new Date().toISOString());
  expect(readTeamUsage(day, day)).toMatchObject({ requests: 0, tokens: 0, partialRequests: true, partialTokens: true,
    costs: [{ currency: "USD", knownTotal: 0, isPartial: true }] });
});

it("does not treat dates before an account existed as missing usage", () => {
  const day = "2026-11-02";
  vi.setSystemTime(new Date(`${day}T12:00:00.000Z`));
  const account = createAccount({ name: "Created midweek", kind: "relay", adapter: "sub2api" });
  saveUsageScan(account.id, [{ date: day, requests: 2, tokens: 10, actualCost: 0, currency: "USD" }], day, new Date().toISOString());
  expect(readTeamUsage("2026-11-01", day)).toMatchObject({ partialRequests: false, partialTokens: false, requests: 2, tokens: 10,
    costs: [{ currency: "USD", isPartial: false }] });
});
