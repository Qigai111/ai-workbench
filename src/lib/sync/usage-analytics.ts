import { lastUsageScan, pendingUsageModelDates, saveUsageModels, saveUsageScan } from "@/db/usage-analytics";
import { fetchSub2ApiAnalytics } from "@/lib/adapters/sub2api";
import { nowIso, todayInTimezone } from "@/lib/time";
import type { Account } from "@/lib/types";
import { ANALYTICS_TIMEZONE, shiftUsageDate } from "@/lib/usage-analytics";

export async function syncUsageAnalytics(account: Pick<Account, "id" | "baseUrl">, secret: string) {
  const deadline = Date.now() + 18_000;
  const today = todayInTimezone(ANALYTICS_TIMEZONE);
  const yesterday = shiftUsageDate(today, -1);
  const lastScan = lastUsageScan(account.id);
  const earliest = shiftUsageDate(today, -89);
  const recentStart = shiftUsageDate(today, -6);
  const start = lastScan ? [earliest, [lastScan, recentStart].sort()[0]].sort()[1] : earliest;
  const lookback = start === recentStart && lastScan ? 7 : 90;
  const overview = await fetchSub2ApiAnalytics(account, secret, start, today, lookback);
  if (!overview.daily) return "unavailable";
  saveUsageScan(account.id, overview.daily.filter((day) => day.date >= start && day.date <= today), today, nowIso());

  // Bound work under the existing sync lock. Older unprocessed dates resume next sync.
  const batchLimit = 24;
  const dates = pendingUsageModelDates(account.id, earliest, yesterday, today, batchLimit + 1);
  let partial = dates.length > batchLimit;
  const batch = dates.slice(0, batchLimit);
  for (let index = 0; index < batch.length; index += 4) {
    if (Date.now() >= deadline) return "partial";
    await Promise.all(batch.slice(index, index + 4).map(async (date) => {
      try {
        // The server bounds daily_usage by `days` independently of the model date filter.
        const result = await fetchSub2ApiAnalytics(account, secret, date, date, 90);
        saveUsageModels(account.id, date, result.daily?.find((day) => day.date === date), result.models, today, nowIso());
        if (result.models === null) partial = true;
      } catch {
        // Keep models_checked_on unset on transient failures so the next sync retries this date.
        partial = true;
      }
    }));
  }
  return partial ? "partial" : "ok";
}
