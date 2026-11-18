import { listAccounts, pendingSyncRequests, claimSyncRequest, finishSyncRequest, getSyncIntervalMinutes, requeueInterruptedSyncRequests, requeueSyncRequest } from "@/db/repositories";
import { syncAccount } from "@/lib/sync/runner";

const nextSyncAt = new Map<number, number>();
const failures = new Map<number, number>();
let tickRunning = false;
requeueInterruptedSyncRequests();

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
    failures.set(accountId, 0);
    nextSyncAt.set(accountId, Date.now() + getSyncIntervalMinutes() * 60_000);
    finishSyncRequest(id, outcome.status === "error" ? "error" : "done", outcome.message);
  }
}

async function processAutomaticSync(): Promise<void> {
  const interval = getSyncIntervalMinutes() * 60_000;
  for (const account of listAccounts()) {
    if (account.kind !== "relay" || account.adapter === "manual") continue;
    if (Date.now() < (nextSyncAt.get(account.id) || 0)) continue;
    const outcome = await syncAccount(account.id, "worker");
    if (outcome.status === "busy") {
      nextSyncAt.set(account.id, Date.now() + 5_000);
    } else if (outcome.status === "error") {
      const count = (failures.get(account.id) || 0) + 1;
      failures.set(account.id, count);
      const backoff = Math.min(interval * 2 ** count, 6 * 60 * 60_000);
      nextSyncAt.set(account.id, Date.now() + backoff + Math.floor(Math.random() * 30_000));
    } else {
      failures.set(account.id, 0);
      nextSyncAt.set(account.id, Date.now() + interval);
    }
  }
}

async function tick(): Promise<void> {
  if (tickRunning) return;
  tickRunning = true;
  try {
    await processRequests();
    await processAutomaticSync();
  } finally {
    tickRunning = false;
  }
}

console.log("AI Workbench worker started; request poll interval: 5s");
await tick();
setInterval(() => void tick().catch((error) => console.error("worker tick failed", error)), 5_000);
