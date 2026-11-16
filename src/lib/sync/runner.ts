import { getAccount, getCredential, beginSyncRun, finishSyncRun, acquireSyncLock, releaseSyncLock, upsertDailyUsage, addUsageSample, dailyUsageBaseline, updateCapabilities, markDailyUsageStatus } from "@/db/repositories";
import { getAdapter } from "@/lib/adapters/registry";
import { adapterError } from "@/lib/adapters/newapi";
import { todayInTimezone, nowIso } from "@/lib/time";

export interface SyncOutcome {
  status: "ok" | "partial" | "error" | "busy";
  message: string;
}

export async function syncAccount(accountId: number, trigger: "manual" | "worker" | "probe" = "manual"): Promise<SyncOutcome> {
  const account = getAccount(accountId);
  if (!account || account.kind !== "relay") return { status: "error", message: "找不到中转站账户" };
  if (!acquireSyncLock(accountId, 90)) return { status: "busy", message: "该账户正在同步" };
  let runId: number | null = null;
  try {
    runId = beginSyncRun(accountId, trigger);
    const usageDate = todayInTimezone();
    const baseline = dailyUsageBaseline(accountId, usageDate);
    const credential = getCredential(accountId);
    if (!credential) throw new Error("未配置账户访问凭据");
    const adapter = getAdapter(account.adapter);
    const result = await adapter.fetchUsage(account, credential.secret);

    let consumed = result.consumedToday;
    let source = "stat";
    if (consumed === null && baseline?.balanceQuota !== null && baseline?.balanceQuota !== undefined && result.balanceQuota !== null) {
      const difference = baseline.balanceQuota - result.balanceQuota;
      if (difference >= 0) {
        consumed = difference;
        source = "estimate";
      }
    }
    if (consumed === null && baseline?.usedQuota !== null && baseline?.usedQuota !== undefined && result.usedQuota !== null) {
      const difference = result.usedQuota - baseline.usedQuota;
      if (difference >= 0) {
        consumed = difference;
        source = "estimate";
      }
    }
    if (result.rollingPercent !== null) source = "plan_window";
    else if (consumed === null) source = "unknown";

    upsertDailyUsage({
      accountId,
      usageDate,
      consumedQuota: consumed,
      balanceQuota: result.balanceQuota,
      planRemainingQuota: result.planRemainingQuota,
      planResetAt: result.planResetAt,
      rollingPercent: result.rollingPercent ?? null,
      rollingResetAt: result.rollingResetAt ?? null,
      weeklyPercent: result.weeklyPercent ?? null,
      weeklyResetAt: result.weeklyResetAt ?? null,
      planTier: result.planTier ?? null,
      source,
      status: source === "plan_window" ? "ok" : (result.consumedToday === null ? "partial" : "ok"),
    });
    addUsageSample(accountId, result.balanceQuota, result.usedQuota);
    updateCapabilities(accountId, result.capabilities, result.quotaPerUnit, nowIso());
    const status = source === "plan_window" ? "ok" : (result.consumedToday === null ? "partial" : "ok");
    finishSyncRun(runId, status, null, result.capabilities);
    return { status, message: status === "ok" ? "同步完成" : "余额已更新，今日统计接口不可用" };
  } catch (error) {
    const message = adapterError(error).replace(/(?:sk-|Bearer\s*)[A-Za-z0-9._-]{8,}/gi, "[已隐藏]");
    markDailyUsageStatus(accountId, "error");
    if (runId !== null) finishSyncRun(runId, "error", message, account.capabilities);
    return { status: "error", message };
  } finally {
    releaseSyncLock(accountId);
  }
}
