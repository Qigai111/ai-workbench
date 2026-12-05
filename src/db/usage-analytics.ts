import { getDb } from "@/db/client";
import type { AnalyticsAccount, AnalyticsDay, UsageDay, UsageModel } from "@/lib/usage-analytics";

export function lastUsageScan(accountId: number): string | undefined {
  return getDb().prepare("SELECT scanned_on FROM usage_analytics_sync WHERE account_id = ?").get(accountId)?.scanned_on as string | undefined;
}

export function readRelayBillingDays(start: string, end: string) {
  return getDb().prepare(`
    SELECT account_id, usage_date, requests, total_tokens, actual_cost, currency
    FROM usage_daily_sub2api WHERE usage_date BETWEEN ? AND ?
    UNION ALL
    SELECT snapshot.account_id, date(snapshot.sampled_at, '+8 hours'),
      json_extract(snapshot.snapshot_json, '$.today.requests'),
      json_extract(snapshot.snapshot_json, '$.today.tokens'),
      json_extract(snapshot.snapshot_json, '$.today.actualCost'),
      json_extract(snapshot.snapshot_json, '$.currency')
    FROM sub2api_usage snapshot JOIN accounts ON accounts.id = snapshot.account_id
    WHERE accounts.adapter = 'sub2api' AND accounts.site_timezone = 'Asia/Shanghai'
      AND json_type(snapshot.snapshot_json, '$.today') = 'object'
      AND date(snapshot.sampled_at, '+8 hours') BETWEEN ? AND ?
      AND NOT EXISTS (SELECT 1 FROM usage_daily_sub2api day WHERE day.account_id = snapshot.account_id
        AND day.usage_date = date(snapshot.sampled_at, '+8 hours'))
  `).all(start, end, start, end);
}

function transaction(write: () => void) {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    write();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function dailyUpsert() {
  return getDb().prepare(`
    INSERT INTO usage_daily_sub2api(account_id, usage_date, requests, total_tokens, actual_cost, currency, sampled_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_id, usage_date) DO UPDATE SET
      requests = excluded.requests, total_tokens = excluded.total_tokens,
      actual_cost = excluded.actual_cost, currency = excluded.currency, sampled_at = excluded.sampled_at,
      models_sampled_at = NULL, models_checked_on = NULL
    WHERE requests IS NOT excluded.requests OR total_tokens IS NOT excluded.total_tokens
       OR actual_cost IS NOT excluded.actual_cost OR currency IS NOT excluded.currency
  `);
}

export function saveUsageScan(accountId: number, days: UsageDay[], today: string, sampledAt: string) {
  transaction(() => {
    const upsert = dailyUpsert();
    for (const day of days) upsert.run(accountId, day.date, day.requests, day.tokens, day.actualCost, day.currency, sampledAt);
    getDb().prepare(`INSERT INTO usage_analytics_sync(account_id, scanned_on) VALUES (?, ?)
      ON CONFLICT(account_id) DO UPDATE SET scanned_on = excluded.scanned_on`).run(accountId, today);
  });
}

export function pendingUsageModelDates(accountId: number, earliest: string, yesterday: string, today: string, limit: number) {
  return getDb().prepare(`
    SELECT usage_date FROM usage_daily_sub2api
    WHERE account_id = ? AND usage_date BETWEEN ? AND ? AND (usage_date >= ? OR
      (models_sampled_at IS NULL AND (models_checked_on IS NULL OR models_checked_on < ?)))
    ORDER BY usage_date DESC LIMIT ?
  `).all(accountId, earliest, today, yesterday, today, limit).map((row) => String(row.usage_date));
}

export function saveUsageModels(accountId: number, date: string, day: UsageDay | undefined, models: UsageModel[] | null, today: string, sampledAt: string) {
  transaction(() => {
    const db = getDb();
    if (day) dailyUpsert().run(accountId, date, day.requests, day.tokens, day.actualCost, day.currency, sampledAt);
    if (models === null || !day) {
      db.prepare("UPDATE usage_daily_sub2api SET models_checked_on = ? WHERE account_id = ? AND usage_date = ?").run(today, accountId, date);
      return;
    }
    db.prepare("DELETE FROM usage_daily_model WHERE account_id = ? AND usage_date = ?").run(accountId, date);
    const insert = db.prepare(`
      INSERT INTO usage_daily_model(account_id, usage_date, model, requests, total_tokens, actual_cost, currency,
        input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens, sampled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const model of models) insert.run(accountId, date, model.model, model.requests, model.tokens, model.actualCost, day.currency,
      model.inputTokens, model.outputTokens, model.cacheCreationTokens, model.cacheReadTokens, sampledAt);
    db.prepare("UPDATE usage_daily_sub2api SET models_checked_on = ?, models_sampled_at = ?, sampled_at = ? WHERE account_id = ? AND usage_date = ?")
      .run(today, sampledAt, sampledAt, accountId, date);
  });
}

export function listAnalyticsAccounts(): AnalyticsAccount[] {
  return getDb().prepare(`
    SELECT a.id, a.name, a.archived_at, a.adapter, (SELECT MIN(usage_date) FROM usage_daily_sub2api WHERE account_id = a.id) AS first_date
    FROM accounts a WHERE (a.adapter = 'sub2api' AND a.archived_at IS NULL)
      OR EXISTS (SELECT 1 FROM usage_daily_sub2api WHERE account_id = a.id)
    ORDER BY a.archived_at IS NOT NULL OR a.adapter != 'sub2api', a.id
  `).all().map((row) => ({ id: Number(row.id), name: String(row.name), archived: row.archived_at !== null,
    canRefresh: row.archived_at === null && row.adapter === "sub2api", firstDate: row.first_date as string | null }));
}

export function listOverviewUsageAccounts(start: string, end: string): { id: number; name: string; adapter: string; createdAt: string; archivedAt: string | null; firstDate: string | null }[] {
  return getDb().prepare(`
    SELECT a.id, a.name, a.adapter, a.created_at, a.archived_at,
      (SELECT MIN(usage_date) FROM usage_daily_sub2api WHERE account_id = a.id) AS first_date
    FROM accounts a
    WHERE (a.adapter = 'sub2api' AND (a.archived_at IS NULL OR date(a.archived_at, '+8 hours') >= ?))
       OR EXISTS (SELECT 1 FROM usage_daily_sub2api WHERE account_id = a.id AND usage_date BETWEEN ? AND ?)
    ORDER BY a.archived_at IS NOT NULL, a.id
  `).all(start, start, end).map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    adapter: String(row.adapter),
    createdAt: String(row.created_at),
    archivedAt: row.archived_at == null ? null : String(row.archived_at),
    firstDate: row.first_date == null ? null : String(row.first_date),
  }));
}

export function readAnalyticsDays(accountId: number, start: string, end: string): AnalyticsDay[] {
  const db = getDb();
  // One statement so the daily row and its models always come from the same SQLite read snapshot.
  const rows = db.prepare(`
    SELECT d.*, m.model, m.requests AS model_requests, m.total_tokens AS model_tokens, m.actual_cost AS model_cost,
      m.currency AS model_currency, m.input_tokens, m.output_tokens, m.cache_creation_tokens, m.cache_read_tokens
    FROM usage_daily_sub2api d LEFT JOIN usage_daily_model m USING(account_id, usage_date)
    WHERE d.account_id = ? AND d.usage_date BETWEEN ? AND ? ORDER BY d.usage_date, m.model
  `).all(accountId, start, end);
  const days = new Map<string, AnalyticsDay>();
  for (const row of rows) {
    const date = String(row.usage_date);
    let day = days.get(date);
    if (!day) {
      day = { date, requests: row.requests as number | null, tokens: row.total_tokens as number | null,
        actualCost: row.actual_cost as number | null, currency: row.currency as string | null, sampledAt: String(row.sampled_at),
        modelsCurrent: row.models_sampled_at !== null, modelsCheckedOn: row.models_checked_on as string | null, models: [] };
      days.set(date, day);
    }
    if (row.model !== null) day.models.push({ model: String(row.model), requests: row.model_requests as number | null,
      tokens: row.model_tokens as number | null, actualCost: row.model_cost as number | null, currency: row.model_currency as string | null,
      inputTokens: row.input_tokens as number | null, outputTokens: row.output_tokens as number | null,
      cacheCreationTokens: row.cache_creation_tokens as number | null, cacheReadTokens: row.cache_read_tokens as number | null });
  }
  return [...days.values()];
}
