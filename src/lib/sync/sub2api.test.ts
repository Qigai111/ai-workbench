import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createAccount } from "@/app/api/accounts/route";
import { PATCH as editAccount } from "@/app/api/accounts/[id]/route";
import { POST as probeAccount } from "@/app/api/accounts/[id]/probe/route";
import { closeDb, getDb } from "@/db/client";
import { getAccount, getCredential, pendingSyncRequests } from "@/db/repositories";
import { fetchJson } from "@/lib/adapters/http";
import { syncAccount } from "@/lib/sync/runner";

const sandbox = vi.hoisted(() => ({ dir: "" }));
vi.mock("@/lib/paths", () => ({ dataDirectory: () => sandbox.dir }));
vi.mock("@/lib/adapters/http", { spy: true });
const fetchMock = vi.mocked(fetchJson);

const origin = "http://localhost:3100";
function request(method: string, body?: unknown) {
  return new Request(`${origin}/api/accounts`, { method, headers: { origin, host: "localhost:3100", "content-type": "application/json" }, body: JSON.stringify(body) });
}

async function createRelay() {
  const response = await createAccount(request("POST", { name: "Relay fixture", kind: "relay", adapter: "sub2api", baseUrl: "https://relay.example/v1", credential: "sk-fixture-1234" }));
  expect(response.status).toBe(201);
  return (await response.json()).account.id as number;
}

beforeEach(() => {
  sandbox.dir = mkdtempSync(join(tmpdir(), "aiw-sub2api-test-"));
  vi.stubEnv("AIW_MASTER_KEY", randomBytes(32).toString("base64"));
});

afterEach(() => {
  closeDb();
  rmSync(sandbox.dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("Sub2API sync and account routes", () => {
  it("encrypts the Key, schedules the first sync, probes, and retains the last snapshot on failure", async () => {
    const id = await createRelay();
    expect(pendingSyncRequests()).toEqual([expect.objectContaining({ account_id: id, status: "queued" })]);
    expect(getAccount(id)).toMatchObject({ baseUrl: "https://relay.example", credentialHint: "1234", credentialKind: "model_key" });
    expect(getDb().prepare("SELECT ciphertext FROM credentials").get()?.ciphertext).not.toContain("sk-fixture-1234");

    const data = { isValid: true, mode: "unrestricted", unit: "USD", balance: 17.5, usage: { today: { actual_cost: 0.03 } } };
    fetchMock.mockResolvedValue({ status: 200, data });
    const probe = await probeAccount(request("POST"), { params: Promise.resolve({ id: String(id) }) });
    expect(probe.status).toBe(200);
    expect(getAccount(id)?.sub2apiUsage).toBeNull();
    expect((await syncAccount(id, "worker")).status).toBe("ok");
    const last = getAccount(id)?.sub2apiUsage;
    expect(last).toMatchObject({ snapshot: { walletBalance: 1750000000, today: { actualCost: 3000000 } }, status: "ok" });
    expect(getAccount(id)?.usage).toBeNull();

    fetchMock.mockResolvedValue({ status: 503, data: null });
    expect((await syncAccount(id)).status).toBe("error");
    expect(getAccount(id)?.sub2apiUsage).toEqual({ ...last, status: "error" });
  });

  it("requires a new credential when switching destination and clears a replaced Key's snapshot", async () => {
    const id = await createRelay();
    const context = { params: Promise.resolve({ id: String(id) }) };
    fetchMock.mockResolvedValue({ status: 200, data: { isValid: true, usage: { total: { requests: 3 } } } });
    expect((await syncAccount(id)).status).toBe("partial");

    const rename = await editAccount(request("PATCH", { name: "Renamed" }), context);
    expect(rename.status).toBe(200);
    expect(getAccount(id)?.sub2apiUsage?.snapshot?.total?.requests).toBe(3);

    const blocked = await editAccount(request("PATCH", { baseUrl: "https://second.example/v1" }), context);
    expect(blocked.status).toBe(400);
    expect(getAccount(id)?.baseUrl).toBe("https://relay.example");

    const changed = await editAccount(request("PATCH", { baseUrl: "https://second.example/v1", credential: "sk-fixture-5678" }), context);
    expect(changed.status).toBe(200);
    expect(getAccount(id)).toMatchObject({ baseUrl: "https://second.example", sub2apiUsage: null });
    expect(getCredential(id)?.secret).toBe("sk-fixture-5678");
  });
});
