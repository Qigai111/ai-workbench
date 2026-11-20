import { listAccounts, pendingSyncRequests, claimSyncRequest, finishSyncRequest, getSyncIntervalMinutes, requeueInterruptedSyncRequests, requeueSyncRequest } from "@/db/repositories";
import { syncAccount } from "@/lib/sync/runner";
import { workspaceIds } from "@/db/identity";
import { inWorkspace, workspaceId } from "@/lib/workspace";
import { hasCodexLogin } from "@/lib/adapters/codex";

const nextSyncAt = new Map<string, number>();
const failures = new Map<string, number>();
const initialized = new Set<number>();
const syncKey = (accountId: number) => `${workspaceId()}:${accountId}`;
let tickRunning = false;

async function processRequests(): Promise<void> {
  for (const request of pendingSyncRequests(10)) {
    const id = Number(request.id);
    const accountId = Number(request.account_id);
    if (!claimSyncRequest(id)) continue;
    const outcome = await syncAccount(accountId, "manual");
    if (outcome.status === "busy") {
      requeueSyncRequest(id);
      continue;
    }
    failures.set(syncKey(accountId), 0);
    nextSyncAt.set(syncKey(accountId), Date.now() + getSyncIntervalMinutes() * 60_000);
    finishSyncRequest(id, outcome.status === "error" ? "error" : "done", outcome.message);
  }
}

async function processAutomaticSync(): Promise<void> {
  const interval = getSyncIntervalMinutes() * 60_000;
  for (const account of listAccounts()) {
    if (account.kind !== "relay" || account.adapter === "manual") continue;
    if (account.adapter === "codex" && !hasCodexLogin(account.id)) continue;
    const key = syncKey(account.id);
    if (Date.now() < (nextSyncAt.get(key) || 0)) continue;
    const outcome = await syncAccount(account.id, "worker");
    if (outcome.status === "busy") {
      nextSyncAt.set(key, Date.now() + 5_000);
    } else if (outcome.status === "error") {
      const count = (failures.get(key) || 0) + 1;
      failures.set(key, count);
      const backoff = Math.min(interval * 2 ** count, 6 * 60 * 60_000);
      nextSyncAt.set(key, Date.now() + backoff + Math.floor(Math.random() * 30_000));
    } else {
      failures.set(key, 0);
      nextSyncAt.set(key, Date.now() + interval);
    }
  }
}

async function tick(): Promise<void> {
  if (tickRunning) return;
  tickRunning = true;
  try {
    for (const id of new Set([1, ...workspaceIds()])) {
      try {
        await inWorkspace(id, async () => {
          if (!initialized.has(id)) {
            requeueInterruptedSyncRequests();
            initialized.add(id);
          }
          await processRequests();
          await processAutomaticSync();
        });
      } catch (error) {
        console.error(`worker workspace ${id} failed`, error);
      }
    }
  } finally {
    tickRunning = false;
  }
}

console.log("AI Workbench worker started; request poll interval: 5s");
await tick();
setInterval(() => void tick().catch((error) => console.error("worker tick failed", error)), 5_000);
