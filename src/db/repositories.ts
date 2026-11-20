import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/db/client";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { localDayStartUnix, nowIso, todayInTimezone } from "@/lib/time";
import { weekdayForDate, weeklyOccurrences } from "@/lib/tasks/recurrence";
import type { Account, CodexSnapshot, CodexUsage, DailyUsage, GlmCodingSnapshot, GlmCodingUsage, Sub2ApiSnapshot, Sub2ApiUsage, Subscription, SyncRun, Task, TaskItem, TaskType } from "@/lib/types";

type SqlValue = string | number | bigint | Uint8Array | null;
type Row = Record<string, SqlValue>;

function db(): DatabaseSync {
  return getDb();
}

function jsonObject(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== "string") return {};
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(parsed).map(([key, item]) => [key, Boolean(item)]));
  } catch {
    return {};
  }
}

function mapUsage(row: Row | undefined): DailyUsage | null {
  if (!row) return null;
  return {
    accountId: Number(row.usage_account_id ?? row.account_id),
    usageDate: String(row.usage_date),
    consumedQuota: row.consumed_quota == null ? null : Number(row.consumed_quota),
    balanceQuota: row.balance_quota == null ? null : Number(row.balance_quota),
    planRemainingQuota: row.plan_remaining_quota == null ? null : Number(row.plan_remaining_quota),
    planResetAt: row.plan_reset_at == null ? null : String(row.plan_reset_at),
    rollingPercent: row.rolling_percent == null ? null : Number(row.rolling_percent),
    rollingResetAt: row.rolling_reset_at == null ? null : String(row.rolling_reset_at),
    weeklyPercent: row.weekly_percent == null ? null : Number(row.weekly_percent),
    weeklyResetAt: row.weekly_reset_at == null ? null : String(row.weekly_reset_at),
    planTier: row.plan_tier == null ? null : String(row.plan_tier),
    source: String(row.source),
    status: String(row.status),
    updatedAt: String(row.updated_at),
  };
}

function mapAccount(row: Row): Account {
  return {
    id: Number(row.id),
    name: String(row.name),
    kind: row.kind as Account["kind"],
    adapter: row.adapter as Account["adapter"],
    baseUrl: row.base_url == null ? null : String(row.base_url),
    currency: String(row.currency),
    quotaPerUnit: row.quota_per_unit == null ? null : Number(row.quota_per_unit),
    siteTimezone: String(row.site_timezone),
    archivedAt: row.archived_at == null ? null : String(row.archived_at),
    createdAt: String(row.created_at),
    credentialKind: row.credential_kind == null ? null : row.credential_kind as Account["credentialKind"],
    credentialHint: row.credential_hint == null ? null : String(row.credential_hint),
    capabilities: jsonObject(row.capabilities_json),
    lastOkAt: row.last_ok_at == null ? null : String(row.last_ok_at),
    usage: mapUsage(row.usage_account_id == null ? undefined : row),
    sub2apiUsage: row.sub2api_status == null ? null : {
      snapshot: typeof row.sub2api_snapshot === "string" ? JSON.parse(row.sub2api_snapshot) as Sub2ApiSnapshot : null,
      status: row.sub2api_status as Sub2ApiUsage["status"],
      sampledAt: row.sub2api_sampled_at == null ? null : String(row.sub2api_sampled_at),
    },
    glmCodingUsage: row.glm_status == null ? null : {
      snapshot: typeof row.glm_snapshot === "string" ? JSON.parse(row.glm_snapshot) as GlmCodingSnapshot : null,
      status: row.glm_status as GlmCodingUsage["status"],
      sampledAt: row.glm_sampled_at == null ? null : String(row.glm_sampled_at),
    },
    codexUsage: row.codex_status == null ? null : {
      snapshot: typeof row.codex_snapshot === "string" ? JSON.parse(row.codex_snapshot) as CodexSnapshot : null,
      status: row.codex_status as CodexUsage["status"],
      sampledAt: row.codex_sampled_at == null ? null : String(row.codex_sampled_at),
    },
  };
}

export function listAccounts(): Account[] {
  const today = todayInTimezone();
  const rows = db().prepare(`
    SELECT a.*, c.kind AS credential_kind, c.hint AS credential_hint,
           c.capabilities_json, c.last_ok_at,
           u.account_id AS usage_account_id, u.usage_date, u.consumed_quota,
           u.balance_quota, u.plan_remaining_quota, u.plan_reset_at,
           u.rolling_percent, u.rolling_reset_at, u.weekly_percent, u.weekly_reset_at, u.plan_tier,
           u.source, u.status, u.updated_at,
           s.status AS sub2api_status, s.snapshot_json AS sub2api_snapshot, s.sampled_at AS sub2api_sampled_at,
           g.status AS glm_status, g.snapshot_json AS glm_snapshot, g.sampled_at AS glm_sampled_at,
           x.status AS codex_status, x.snapshot_json AS codex_snapshot, x.sampled_at AS codex_sampled_at
    FROM accounts a
    LEFT JOIN credentials c ON c.id = (SELECT id FROM credentials WHERE account_id = a.id ORDER BY id DESC LIMIT 1)
    LEFT JOIN usage_daily u ON u.account_id = a.id AND u.usage_date = ? AND a.adapter NOT IN ('sub2api', 'glmcoding', 'codex')
    LEFT JOIN sub2api_usage s ON s.account_id = a.id AND a.adapter = 'sub2api'
    LEFT JOIN glm_coding_usage g ON g.account_id = a.id AND a.adapter = 'glmcoding'
    LEFT JOIN codex_usage x ON x.account_id = a.id AND a.adapter = 'codex'
    WHERE a.archived_at IS NULL
    ORDER BY a.kind, a.id
  `).all(today) as Row[];
  return rows.map(mapAccount);
}

export function getAccount(id: number): Account | null {
  return listAccounts().find((account) => account.id === id) ?? null;
}

export interface AccountInput {
  name: string;
  kind: Account["kind"];
  adapter: Account["adapter"];
  baseUrl?: string | null;
  currency?: string;
  siteTimezone?: string;
  credential?: string;
  credentialKind?: "account_token" | "model_key";
}

export function createAccount(input: AccountInput): Account {
  const createdAt = nowIso();
  const encrypted = input.credential ? encryptSecret(input.credential) : null;
  const connection = db();
  connection.exec("BEGIN IMMEDIATE");
  let id: number;
  try {
    const result = connection.prepare(`
      INSERT INTO accounts(name, kind, adapter, base_url, currency, site_timezone, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(input.name.trim(), input.kind, input.adapter, input.baseUrl || null, input.currency || "USD", input.siteTimezone || "Asia/Shanghai", createdAt);
    id = Number(result.lastInsertRowid);
    if (encrypted && input.credential) insertCredential(connection, id, input.credential, encrypted, input.credentialKind || "account_token");
    connection.exec("COMMIT");
  } catch (error) {
    connection.exec("ROLLBACK");
    throw error;
  }
  return getAccount(id)!;
}

export function updateAccount(id: number, input: Partial<AccountInput>): Account | null {
  const current = getAccount(id);
  if (!current) return null;
  const encrypted = input.credential ? encryptSecret(input.credential) : null;
  const connection = db();
  connection.exec("BEGIN IMMEDIATE");
  try {
    connection.prepare(`
      UPDATE accounts SET name = ?, kind = ?, adapter = ?, base_url = ?, currency = ?, site_timezone = ? WHERE id = ?
    `).run(input.name?.trim() || current.name, input.kind || current.kind, input.adapter || current.adapter, input.baseUrl === undefined ? current.baseUrl : input.baseUrl, input.currency || current.currency, input.siteTimezone || current.siteTimezone, id);
    if (encrypted && input.credential) {
      connection.prepare("DELETE FROM credentials WHERE account_id = ?").run(id);
      insertCredential(connection, id, input.credential, encrypted, input.credentialKind || current.credentialKind || "account_token");
    }
    if (encrypted || (input.adapter !== undefined && input.adapter !== current.adapter) || (input.baseUrl !== undefined && input.baseUrl !== current.baseUrl)) {
      if (current.adapter === "sub2api") connection.prepare("DELETE FROM sub2api_usage WHERE account_id = ?").run(id);
      if (current.adapter === "glmcoding") connection.prepare("DELETE FROM glm_coding_usage WHERE account_id = ?").run(id);
    }
    connection.exec("COMMIT");
  } catch (error) {
    connection.exec("ROLLBACK");
    throw error;
  }
  return getAccount(id);
}

export function archiveAccount(id: number): void {
  db().prepare("UPDATE accounts SET archived_at = ? WHERE id = ?").run(nowIso(), id);
}

export function setCredential(accountId: number, secret: string, kind: "account_token" | "model_key"): void {
  const encrypted = encryptSecret(secret);
  const connection = db();
  connection.exec("BEGIN IMMEDIATE");
  try {
    connection.prepare("DELETE FROM credentials WHERE account_id = ?").run(accountId);
    insertCredential(connection, accountId, secret, encrypted, kind);
    connection.exec("COMMIT");
  } catch (error) {
    connection.exec("ROLLBACK");
    throw error;
  }
}

function insertCredential(connection: DatabaseSync, accountId: number, secret: string, encrypted: string, kind: "account_token" | "model_key"): void {
  const hint = secret.length > 4 ? secret.slice(-4) : "****";
  connection.prepare(`
    INSERT INTO credentials(account_id, kind, ciphertext, key_version, hint, created_at)
    VALUES (?, ?, ?, 1, ?, ?)
  `).run(accountId, kind, encrypted, hint, nowIso());
}

export function getCredential(accountId: number): { secret: string; kind: "account_token" | "model_key" } | null {
  const row = db().prepare("SELECT ciphertext, kind FROM credentials WHERE account_id = ? ORDER BY id DESC LIMIT 1").get(accountId) as Row | undefined;
  if (!row) return null;
  return { secret: decryptSecret(String(row.ciphertext)), kind: row.kind as "account_token" | "model_key" };
}

export function updateCapabilities(accountId: number, capabilities: object, quotaPerUnit: number | null, lastOkAt: string | null): void {
  db().prepare("UPDATE accounts SET quota_per_unit = COALESCE(?, quota_per_unit) WHERE id = ?").run(quotaPerUnit, accountId);
  db().prepare("UPDATE credentials SET capabilities_json = ?, last_ok_at = COALESCE(?, last_ok_at) WHERE account_id = ?").run(JSON.stringify(capabilities), lastOkAt, accountId);
}

export function upsertDailyUsage(usage: Omit<DailyUsage, "updatedAt">): void {
  db().prepare(`
    INSERT INTO usage_daily(account_id, usage_date, consumed_quota, balance_quota, plan_remaining_quota, plan_reset_at,
                            rolling_percent, rolling_reset_at, weekly_percent, weekly_reset_at, plan_tier,
                            source, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_id, usage_date) DO UPDATE SET
      consumed_quota = excluded.consumed_quota,
      balance_quota = excluded.balance_quota,
      plan_remaining_quota = excluded.plan_remaining_quota,
      plan_reset_at = excluded.plan_reset_at,
      rolling_percent = excluded.rolling_percent,
      rolling_reset_at = excluded.rolling_reset_at,
      weekly_percent = excluded.weekly_percent,
      weekly_reset_at = excluded.weekly_reset_at,
      plan_tier = excluded.plan_tier,
      source = excluded.source,
      status = excluded.status,
      updated_at = excluded.updated_at
  `).run(usage.accountId, usage.usageDate, usage.consumedQuota, usage.balanceQuota, usage.planRemainingQuota, usage.planResetAt,
         usage.rollingPercent, usage.rollingResetAt, usage.weeklyPercent, usage.weeklyResetAt, usage.planTier,
         usage.source, usage.status, nowIso());
}

export function addUsageSample(accountId: number, balanceQuota: number | null, usedQuota: number | null): void {
  db().prepare("INSERT INTO usage_samples(account_id, sampled_at, balance_quota, used_quota) VALUES (?, ?, ?, ?)").run(accountId, nowIso(), balanceQuota, usedQuota);
}

export function saveSub2ApiUsage(accountId: number, snapshot: Sub2ApiSnapshot, status: "ok" | "partial", sampledAt: string): void {
  db().prepare(`
    INSERT INTO sub2api_usage(account_id, snapshot_json, status, sampled_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET snapshot_json = excluded.snapshot_json, status = excluded.status, sampled_at = excluded.sampled_at
  `).run(accountId, JSON.stringify(snapshot), status, sampledAt);
}

export function markSub2ApiUsageError(accountId: number): void {
  db().prepare(`
    INSERT INTO sub2api_usage(account_id, status) VALUES (?, 'error')
    ON CONFLICT(account_id) DO UPDATE SET status = 'error'
  `).run(accountId);
}

export function saveGlmCodingUsage(accountId: number, snapshot: GlmCodingSnapshot, status: "ok" | "partial", sampledAt: string): void {
  db().prepare(`
    INSERT INTO glm_coding_usage(account_id, snapshot_json, status, sampled_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET snapshot_json = excluded.snapshot_json, status = excluded.status, sampled_at = excluded.sampled_at
  `).run(accountId, JSON.stringify(snapshot), status, sampledAt);
}

export function markGlmCodingUsageError(accountId: number): void {
  db().prepare(`
    INSERT INTO glm_coding_usage(account_id, status) VALUES (?, 'error')
    ON CONFLICT(account_id) DO UPDATE SET status = 'error'
  `).run(accountId);
}

export function saveCodexUsage(accountId: number, snapshot: CodexSnapshot, status: "ok" | "partial", sampledAt: string): void {
  db().prepare(`
    INSERT INTO codex_usage(account_id, snapshot_json, status, sampled_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET snapshot_json = excluded.snapshot_json, status = excluded.status, sampled_at = excluded.sampled_at
  `).run(accountId, JSON.stringify(snapshot), status, sampledAt);
}

export function markCodexUsageError(accountId: number): void {
  db().prepare(`
    INSERT INTO codex_usage(account_id, status) VALUES (?, 'error')
    ON CONFLICT(account_id) DO UPDATE SET status = 'error'
  `).run(accountId);
}

export function clearCodexUsage(accountId: number): void {
  db().prepare("DELETE FROM codex_usage WHERE account_id = ?").run(accountId);
}

export function dailyUsageBaseline(accountId: number, date: string): { balanceQuota: number | null; usedQuota: number | null } | null {
  const start = new Date(localDayStartUnix(date) * 1000).toISOString();
  const row = db().prepare("SELECT balance_quota, used_quota FROM usage_samples WHERE account_id = ? AND sampled_at < ? ORDER BY sampled_at DESC, id DESC LIMIT 1").get(accountId, start) as Row | undefined;
  return row ? {
    balanceQuota: row.balance_quota == null ? null : Number(row.balance_quota),
    usedQuota: row.used_quota == null ? null : Number(row.used_quota),
  } : null;
}

export function setSyncCapability(accountId: number, capabilities: object, quotaPerUnit: number | null): void {
  updateCapabilities(accountId, capabilities, quotaPerUnit, nowIso());
}

export function beginSyncRun(accountId: number, trigger: string): number {
  const result = db().prepare("INSERT INTO sync_runs(account_id, trigger, started_at, status) VALUES (?, ?, ?, 'running')").run(accountId, trigger, nowIso());
  return Number(result.lastInsertRowid);
}

export function finishSyncRun(id: number, status: string, errorMessage: string | null, capabilities: object): void {
  db().prepare("UPDATE sync_runs SET finished_at = ?, status = ?, error_message = ?, capabilities_json = ? WHERE id = ?").run(nowIso(), status, errorMessage, JSON.stringify(capabilities), id);
}

export function recentSyncRuns(accountId: number, limit = 10): SyncRun[] {
  const rows = db().prepare("SELECT * FROM sync_runs WHERE account_id = ? ORDER BY id DESC LIMIT ?").all(accountId, limit) as Row[];
  return rows.map((row) => ({
    id: Number(row.id), accountId: Number(row.account_id), trigger: String(row.trigger), startedAt: String(row.started_at), finishedAt: row.finished_at == null ? null : String(row.finished_at), status: String(row.status), errorMessage: row.error_message == null ? null : String(row.error_message),
  }));
}

export function acquireSyncLock(accountId: number, seconds = 60): boolean {
  const now = Date.now();
  const expires = new Date(now + seconds * 1000).toISOString();
  db().prepare("DELETE FROM sync_locks WHERE expires_at < ?").run(new Date(now).toISOString());
  const result = db().prepare("INSERT OR IGNORE INTO sync_locks(account_id, expires_at) VALUES (?, ?)").run(accountId, expires);
  return Number(result.changes) === 1;
}

export function releaseSyncLock(accountId: number): void {
  db().prepare("DELETE FROM sync_locks WHERE account_id = ?").run(accountId);
}

export function queueSyncRequest(accountId: number): number {
  const result = db().prepare("INSERT INTO sync_requests(account_id, requested_at) VALUES (?, ?)").run(accountId, nowIso());
  return Number(result.lastInsertRowid);
}

export function latestSyncRequest(id: number): Row | undefined {
  return db().prepare("SELECT * FROM sync_requests WHERE id = ?").get(id) as Row | undefined;
}

export function pendingSyncRequests(limit = 5): Row[] {
  return db().prepare("SELECT * FROM sync_requests WHERE status = 'queued' ORDER BY requested_at LIMIT ?").all(limit) as Row[];
}

export function finishSyncRequest(id: number, status: string, resultMessage: string | null): void {
  db().prepare("UPDATE sync_requests SET status = ?, finished_at = ?, result_message = ? WHERE id = ?").run(status, nowIso(), resultMessage, id);
}

export function claimSyncRequest(id: number): boolean {
  const result = db().prepare("UPDATE sync_requests SET status = 'running' WHERE id = ? AND status = 'queued'").run(id);
  return Number(result.changes) === 1;
}

export function requeueSyncRequest(id: number): void {
  db().prepare("UPDATE sync_requests SET status = 'queued' WHERE id = ? AND status = 'running'").run(id);
}

export function requeueInterruptedSyncRequests(): void {
  db().prepare("UPDATE sync_requests SET status = 'queued', result_message = '上次同步进程中断，已重新排队' WHERE status = 'running'").run();
}

export function markDailyUsageStatus(accountId: number, status: string): void {
  const date = todayInTimezone();
  const current = db().prepare("SELECT * FROM usage_daily WHERE account_id = ? AND usage_date = ?").get(accountId, date) as Row | undefined;
  if (current) {
    db().prepare("UPDATE usage_daily SET status = ?, updated_at = ? WHERE account_id = ? AND usage_date = ?").run(status, nowIso(), accountId, date);
  } else {
    db().prepare("INSERT INTO usage_daily(account_id, usage_date, source, status, updated_at) VALUES (?, ?, 'unknown', ?, ?)").run(accountId, date, status, nowIso());
  }
}

function mapSubscription(row: Row): Subscription {
  return {
    id: Number(row.id), accountId: row.account_id == null ? null : Number(row.account_id), name: String(row.name), priceMinor: row.price_minor == null ? null : Number(row.price_minor), pricingUpdatedAt: row.pricing_updated_at == null ? null : String(row.pricing_updated_at), currency: String(row.currency), billingCycle: String(row.billing_cycle), renewDate: row.renew_date == null ? null : String(row.renew_date), autoRenew: Boolean(row.auto_renew), manualUsed: String(row.manual_used), manualUpdatedAt: row.manual_updated_at == null ? null : String(row.manual_updated_at), notes: String(row.notes), archivedAt: row.archived_at == null ? null : String(row.archived_at), createdAt: String(row.created_at),
  };
}

export function listSubscriptions(includeArchived = false): Subscription[] {
  return (db().prepare("SELECT * FROM subscriptions WHERE archived_at IS NULL OR ? ORDER BY renew_date IS NULL, renew_date, id")
    .all(Number(includeArchived)) as Row[]).map(mapSubscription);
}

export function createSubscription(input: Omit<Subscription, "id" | "createdAt" | "archivedAt" | "manualUpdatedAt" | "pricingUpdatedAt">): Subscription {
  const result = db().prepare(`INSERT INTO subscriptions(account_id, name, price_minor, currency, billing_cycle, renew_date, auto_renew, manual_used, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(input.accountId, input.name.trim(), input.priceMinor, input.currency, input.billingCycle, input.renewDate, input.autoRenew ? 1 : 0, input.manualUsed, input.notes, nowIso());
  if (input.manualUsed.trim()) db().prepare("UPDATE subscriptions SET manual_updated_at = ? WHERE id = ?").run(nowIso(), Number(result.lastInsertRowid));
  return mapSubscription(db().prepare("SELECT * FROM subscriptions WHERE id = ?").get(Number(result.lastInsertRowid)) as Row);
}

export interface SubscriptionInput {
  accountId?: number | null;
  name: string;
  priceMinor: number | null;
  currency: string;
  billingCycle: string;
  renewDate?: string | null;
  autoRenew: boolean;
  manualUsed: string;
  notes: string;
}

export function updateSubscription(id: number, input: Partial<SubscriptionInput>, touchManualUsage = true): Subscription | null {
  const current = db().prepare("SELECT * FROM subscriptions WHERE id = ? AND archived_at IS NULL").get(id) as Row | undefined;
  if (!current) return null;
  const manualChanged = input.manualUsed !== undefined && input.manualUsed !== String(current.manual_used);
  const price = input.priceMinor === undefined ? current.price_minor : input.priceMinor;
  const currency = input.currency ?? current.currency;
  const cycle = input.billingCycle ?? current.billing_cycle;
  const pricingChanged = price !== current.price_minor || currency !== current.currency || cycle !== current.billing_cycle;
  db().prepare(`UPDATE subscriptions SET account_id = ?, name = ?, price_minor = ?, currency = ?, billing_cycle = ?, renew_date = ?, auto_renew = ?, manual_used = ?, manual_updated_at = ?, notes = ?, pricing_updated_at = ? WHERE id = ?`)
    .run(input.accountId === undefined ? current.account_id : input.accountId, input.name ?? current.name, price, currency, cycle, input.renewDate === undefined ? current.renew_date : input.renewDate, input.autoRenew === undefined ? current.auto_renew : Number(input.autoRenew), input.manualUsed ?? current.manual_used, manualChanged && touchManualUsage ? nowIso() : current.manual_updated_at, input.notes ?? current.notes, pricingChanged ? nowIso() : current.pricing_updated_at, id);
  return mapSubscription(db().prepare("SELECT * FROM subscriptions WHERE id = ?").get(id) as Row);
}

export function archiveSubscription(id: number): void {
  db().prepare("UPDATE subscriptions SET archived_at = ? WHERE id = ? AND archived_at IS NULL").run(nowIso(), id);
}

export function saveManualAccountUsage(accountId: number, input: { consumedQuota: number | null; balanceQuota: number | null; remainingQuota: number | null }): void {
  const account = db().prepare("SELECT adapter FROM accounts WHERE id = ? AND archived_at IS NULL").get(accountId);
  if (!account) throw new Error("账户不存在");
  if (account.adapter === "sub2api") throw new Error("Sub2API 用量由站点同步，不支持手填 quota");
  if (account.adapter === "glmcoding") throw new Error("GLM 套餐额度由智谱同步，不支持手填 quota");
  if (account.adapter === "codex") throw new Error("ChatGPT · Codex 额度由 OpenAI 同步");
  const date = todayInTimezone();
  upsertDailyUsage({
    accountId,
    usageDate: date,
    consumedQuota: input.consumedQuota,
    balanceQuota: input.balanceQuota,
    planRemainingQuota: input.remainingQuota,
    planResetAt: null,
    rollingPercent: null,
    rollingResetAt: null,
    weeklyPercent: null,
    weeklyResetAt: null,
    planTier: null,
    source: "manual",
    status: "ok",
  });
}

function mapTask(row: Row): Task {
  let weekdays: number[] = [];
  try { weekdays = JSON.parse(String(row.weekdays_json)) as number[]; } catch { weekdays = []; }
  return {
    id: Number(row.id), title: String(row.title), type: row.type as TaskType, dueDate: row.due_date == null ? null : String(row.due_date), dueTime: row.due_time == null ? null : String(row.due_time), weekdays, priority: Number(row.priority), notes: String(row.notes), paused: Boolean(row.paused), archivedAt: row.archived_at == null ? null : String(row.archived_at), createdAt: String(row.created_at),
  };
}

export interface TaskInput {
  title: string;
  type: TaskType;
  dueDate?: string | null;
  dueTime?: string | null;
  weekdays?: number[];
  priority?: number;
  notes?: string;
}

export function listTasks(): Task[] {
  return (db().prepare("SELECT * FROM tasks WHERE archived_at IS NULL ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date, priority, id").all() as Row[]).map(mapTask);
}

export function createTask(input: TaskInput): Task {
  const result = db().prepare(`INSERT INTO tasks(title, type, due_date, due_time, weekdays_json, priority, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(input.title.trim(), input.type, input.dueDate || null, input.dueTime || null, JSON.stringify(input.weekdays || []), input.priority || 2, input.notes || "", nowIso());
  return mapTask(db().prepare("SELECT * FROM tasks WHERE id = ?").get(Number(result.lastInsertRowid)) as Row);
}

export function updateTask(id: number, input: Partial<TaskInput> & { paused?: boolean }): Task | null {
  const current = db().prepare("SELECT * FROM tasks WHERE id = ? AND archived_at IS NULL").get(id) as Row | undefined;
  if (!current) return null;
  const nextType = input.type || current.type as TaskType;
  const nextDueDate = input.dueDate === undefined ? current.due_date : input.dueDate;
  const oldWeekdays = JSON.parse(String(current.weekdays_json)) as number[];
  const nextWeekdays = input.weekdays ?? oldWeekdays;
  const connection = db();
  connection.exec("BEGIN IMMEDIATE");
  try {
    if (nextType !== current.type) connection.prepare("DELETE FROM task_occurrences WHERE task_id = ?").run(id);
    else if (current.type === "deadline" && nextDueDate !== current.due_date) connection.prepare("DELETE FROM task_occurrences WHERE task_id = ? AND occurrence_date = ?").run(id, current.due_date);
    else if (current.type === "weekly" && JSON.stringify([...nextWeekdays].sort()) !== JSON.stringify([...oldWeekdays].sort())) connection.prepare("DELETE FROM task_occurrences WHERE task_id = ? AND occurrence_date >= ?").run(id, todayInTimezone());
    connection.prepare(`UPDATE tasks SET title = ?, type = ?, due_date = ?, due_time = ?, weekdays_json = ?, priority = ?, notes = ?, paused = ? WHERE id = ?`)
      .run(input.title?.trim() || current.title, nextType, nextDueDate, input.dueTime === undefined ? current.due_time : input.dueTime, JSON.stringify(input.weekdays === undefined ? oldWeekdays : input.weekdays), input.priority ?? current.priority, input.notes ?? current.notes, input.paused === undefined ? current.paused : input.paused ? 1 : 0, id);
    connection.exec("COMMIT");
  } catch (error) {
    connection.exec("ROLLBACK");
    throw error;
  }
  return mapTask(db().prepare("SELECT * FROM tasks WHERE id = ?").get(id) as Row);
}

export function getTask(id: number): Task | null {
  const row = db().prepare("SELECT * FROM tasks WHERE id = ? AND archived_at IS NULL").get(id) as Row | undefined;
  return row ? mapTask(row) : null;
}

export function archiveTask(id: number): void {
  db().prepare("UPDATE tasks SET archived_at = ? WHERE id = ?").run(nowIso(), id);
}

export function listTaskItems(from: string, to: string): TaskItem[] {
  const tasks = listTasks();
  const occurrenceRows = db().prepare(`
    SELECT o.task_id, o.occurrence_date, o.status
    FROM task_occurrences o
    LEFT JOIN tasks t ON t.id = o.task_id
    WHERE o.occurrence_date BETWEEN ? AND ?
       OR (t.type = 'deadline' AND o.occurrence_date = t.due_date AND t.due_date < ? AND t.due_date <= ?)
  `).all(from, to, from, to) as Row[];
  const occurrenceMap = new Map(occurrenceRows.map((row) => [`${row.task_id}:${row.occurrence_date}`, String(row.status) as "done" | "skipped"]));
  const result: TaskItem[] = [];
  for (const task of tasks) {
    if (task.paused) continue;
    const dates = task.type === "deadline"
      ? task.dueDate && task.dueDate <= to && (task.dueDate >= from || !occurrenceMap.has(`${task.id}:${task.dueDate}`)) ? [task.dueDate] : []
      : weeklyOccurrences(task.weekdays, from, to);
    for (const date of dates) {
      const status = occurrenceMap.get(`${task.id}:${date}`);
      result.push({ ...task, occurrenceDate: date, occurrenceStatus: status || "pending" });
    }
  }
  return result.sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate) || a.priority - b.priority || a.id - b.id);
}

export function setTaskOccurrence(taskId: number, date: string, status: "done" | "skipped" | "pending"): void {
  const task = getTask(taskId);
  if (!task) throw new Error("任务不存在");
  const weekday = weekdayForDate(date);
  if (task.type === "deadline" && date !== task.dueDate) throw new Error("截止日任务日期不匹配");
  if (task.type === "weekly" && !task.weekdays.includes(weekday)) throw new Error("该日期不属于任务的重复日");
  if (status === "skipped" && task.type !== "weekly") throw new Error("只有每周任务可以跳过单次安排");
  if (status === "pending") {
    db().prepare("DELETE FROM task_occurrences WHERE task_id = ? AND occurrence_date = ?").run(taskId, date);
    return;
  }
  db().prepare(`INSERT INTO task_occurrences(task_id, occurrence_date, status, done_at) VALUES (?, ?, ?, ?) ON CONFLICT(task_id, occurrence_date) DO UPDATE SET status = excluded.status, done_at = excluded.done_at`)
    .run(taskId, date, status, nowIso());
}

export function recentUsageDays(accountId: number, limit = 7): DailyUsage[] {
  const rows = db().prepare("SELECT * FROM usage_daily WHERE account_id = ? ORDER BY usage_date DESC LIMIT ?").all(accountId, limit) as Row[];
  return rows.map((row) => mapUsage(row)!);
}

export function getSettings(): Record<string, string> {
  const rows = db().prepare("SELECT key, value FROM settings").all() as Row[];
  return Object.fromEntries(rows.map((row) => [String(row.key), String(row.value)]));
}

export function getSyncIntervalMinutes(): number {
  const value = getSettings().syncIntervalMinutes;
  const interval = Number(value || process.env.AIW_SYNC_INTERVAL_MINUTES || 10);
  return Number.isFinite(interval) ? Math.min(1440, Math.max(1, Math.trunc(interval))) : 10;
}

export function updateSettings(values: Record<string, string>): Record<string, string> {
  const statement = db().prepare("INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  for (const [key, value] of Object.entries(values)) statement.run(key, value);
  return getSettings();
}
