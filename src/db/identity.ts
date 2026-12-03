import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { dataRoot } from "@/lib/paths";
import { isNewPasswordLengthValid, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { codexMockEnabled, quotaReportSchema, type ConnectorMode, type ConnectorState, type QuotaReport } from "@/lib/codex-connector";

const dummySalt = randomBytes(16);
const dummyHash = randomBytes(64);
const usernamePattern = /^[a-z0-9][a-z0-9_.-]{2,39}$/;
const passwordOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
export const sessionSeconds = 7 * 24 * 60 * 60;

function passwordDigest(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, passwordOptions, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

let identityDb: DatabaseSync | undefined;

function identity() {
  if (identityDb) return identityDb;
  const db = new DatabaseSync(join(dataRoot(), "identity.db"));
  db.exec(`PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS login_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS _identity_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
  `);
  const migrationPath = join(process.cwd(), "src/db/identity-migrations");
  for (const name of readdirSync(migrationPath).filter((item) => item.endsWith(".sql")).sort()) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (!db.prepare("SELECT 1 FROM _identity_migrations WHERE name = ?").get(name)) {
        db.exec(readFileSync(join(migrationPath, name), "utf8"));
        db.prepare("INSERT INTO _identity_migrations(name, applied_at) VALUES (?, ?)").run(name, new Date().toISOString());
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();
      throw error;
    }
  }
  identityDb = db;
  return db;
}

export function getIdentityDb() {
  return identity();
}

export function closeIdentity() {
  identityDb?.close();
  identityDb = undefined;
}

export function checkIdentityHealth() {
  identity().prepare("SELECT 1").get();
}

export function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

export function workspaceIds(): number[] {
  return identity().prepare("SELECT id FROM users ORDER BY id").all().map(({ id }) => Number(id));
}

export function findWorkspaceUser(userId: number): { id: number; teamAlias: string } | null {
  const row = identity().prepare("SELECT id, team_alias FROM users WHERE id = ?").get(userId);
  return row ? { id: Number(row.id), teamAlias: String(row.team_alias) } : null;
}

export function indexPublishedShare(entryId: string, userId: number): void {
  identity().prepare("INSERT INTO published_shares(entry_id, user_id) VALUES (?, ?) ON CONFLICT(entry_id) DO UPDATE SET user_id = excluded.user_id").run(entryId, userId);
}

export function removePublishedShare(entryId: string): void {
  identity().prepare("DELETE FROM published_shares WHERE entry_id = ?").run(entryId);
}

export function findPublishedShareOwner(entryId: string): number | null {
  const row = identity().prepare("SELECT user_id FROM published_shares WHERE entry_id = ?").get(entryId);
  return row ? Number(row.user_id) : null;
}

export function isSharesBackfilled(): boolean {
  return Boolean(identity().prepare("SELECT 1 FROM identity_meta WHERE key = 'published_shares_backfilled'").get());
}

export function markSharesBackfilled(): void {
  identity().prepare("INSERT OR REPLACE INTO identity_meta(key, value) VALUES ('published_shares_backfilled', '1')").run();
}

export function updateTeamAlias(userId: number, alias: string): string {
  const clean = alias.trim();
  if (clean.length > 32 || /[\p{Cc}\p{Bidi_Control}]/u.test(clean)) {
    throw new Error("团队代号不能超过 32 个字符，也不能包含控制字符");
  }
  if (/^成员\s*\d+$/u.test(clean.normalize("NFKC"))) throw new Error("这个格式保留给匿名成员，请换一个代号");
  try {
    const updated = identity().prepare("UPDATE users SET team_alias = ? WHERE id = ?").run(clean, userId);
    if (!updated.changes) throw new Error("找不到用户");
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed: users.team_alias")) {
      throw new Error("这个团队代号已经被使用");
    }
    throw error;
  }
  return clean;
}

export function listWorkspaceUsers(): { id: number; teamAlias: string }[] {
  return identity().prepare("SELECT id, team_alias FROM users ORDER BY id").all()
    .map(({ id, team_alias }) => ({ id: Number(id), teamAlias: String(team_alias) }));
}

export function findWorkspaceId(username: string): number | null {
  const user = identity().prepare("SELECT id FROM users WHERE username = ?").get(normalizeUsername(username));
  return user ? Number(user.id) : null;
}

export async function setLogin(username: string, password: string, reset = false) {
  username = normalizeUsername(username);
  if (!usernamePattern.test(username)) throw new Error("用户名须为 3–40 位字母、数字、点、短横线或下划线，并以字母或数字开头");
  if (!isNewPasswordLengthValid(password)) throw new Error(`密码须为 ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} 个字符`);
  const salt = randomBytes(16);
  const hash = await passwordDigest(password, salt);
  const db = identity();
  db.exec("BEGIN IMMEDIATE");
  try {
    if (reset) {
      const result = db.prepare("UPDATE users SET salt = ?, password_hash = ? WHERE username = ?").run(salt.toString("hex"), hash.toString("hex"), username);
      if (!result.changes) throw new Error("找不到用户");
      db.prepare("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ?)").run(username);
      db.prepare("UPDATE codex_connectors SET token_hash = NULL, expires_at = NULL WHERE user_id = (SELECT id FROM users WHERE username = ?)").run(username);
      db.prepare("UPDATE shared_quota_members SET token_hash = NULL, token_expires_at = NULL WHERE user_id = (SELECT id FROM users WHERE username = ?)").run(username);
      db.prepare("DELETE FROM login_limits WHERE bucket = ?").run(`user:${username}`);
    } else {
      if (db.prepare("SELECT 1 FROM users WHERE username = ?").get(username)) throw new Error("用户名已存在");
      db.prepare("INSERT INTO users(username, salt, password_hash) VALUES (?, ?, ?)").run(username, salt.toString("hex"), hash.toString("hex"));
    }
    const id = Number(db.prepare("SELECT id FROM users WHERE username = ?").get(username)?.id);
    db.exec("COMMIT");
    return id;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function readCodexConnectors(userId: number): ConnectorState[] {
  const rows = identity().prepare("SELECT mode, expires_at, report_json FROM codex_connectors WHERE user_id = ?").all(userId);
  const modes: ConnectorMode[] = codexMockEnabled() ? ["local", "mock"] : ["local"];
  return modes.map((mode) => {
    const row = rows.find((item) => item.mode === mode);
    return {
      mode,
      expiresAt: typeof row?.expires_at === "number" ? new Date(row.expires_at).toISOString() : null,
      report: typeof row?.report_json === "string" ? quotaReportSchema.parse(JSON.parse(row.report_json)) : null,
    };
  });
}

export function issueCodexConnector(userId: number, mode: ConnectorMode) {
  const token = `aiw_quota_${randomBytes(32).toString("base64url")}`;
  const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
  identity().prepare(`INSERT INTO codex_connectors (user_id, mode, token_hash, expires_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, mode) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at`)
    .run(userId, mode, hashToken(token), expiresAt);
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

export function revokeCodexConnector(userId: number, mode: ConnectorMode) {
  identity().prepare("UPDATE codex_connectors SET token_hash = NULL, expires_at = NULL WHERE user_id = ? AND mode = ?").run(userId, mode);
}

export function hasActiveCodexToken(token: string, now: number): boolean {
  return Boolean(identity().prepare("SELECT 1 FROM codex_connectors WHERE token_hash = ? AND expires_at > ?").get(hashToken(token), now));
}

export function takeSnapshotInvalidAttempt(): boolean {
  const db = identity();
  const now = Date.now();
  const take = db.prepare(`INSERT INTO login_limits(bucket, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET count = login_limits.count + 1
    WHERE login_limits.count < ? RETURNING count`);
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM login_limits WHERE expires_at <= ?").run(now);
    const allowed = Boolean(take.get("codex-snapshot-invalid", now + 60_000, 60));
    if (allowed) db.exec("COMMIT");
    else db.exec("ROLLBACK");
    return allowed;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function recordCodexReport(token: string, report: QuotaReport, now: number) {
  const db = identity();
  const hash = hashToken(token);
  const updated = db.prepare(`UPDATE codex_connectors SET event_id = ?, sampled_at = ?, report_json = ?
    WHERE token_hash = ? AND expires_at > ? AND mode = ?
    AND (sampled_at IS NULL OR (sampled_at < ? AND event_id <> ?))`)
    .run(report.eventId, report.sampledAt, JSON.stringify(report), hash, now, report.mode, report.sampledAt, report.eventId);
  if (updated.changes) return "stored";
  const active = db.prepare("SELECT 1 FROM codex_connectors WHERE token_hash = ? AND expires_at > ? AND mode = ?")
    .get(hash, now, report.mode);
  return active ? "ignored" : "unauthorized";
}

const validToken = (token: string | undefined): token is string => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);

export function sessionUser(token: string | undefined) {
  if (!validToken(token)) return null;
  const row = identity().prepare(`SELECT u.id, u.username, u.team_alias FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).get(hashToken(token), Date.now());
  return row ? { id: Number(row.id), username: String(row.username), teamAlias: String(row.team_alias) } : null;
}

export function revokeSession(token: string | undefined) {
  if (validToken(token)) identity().prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

function takeAuthAttempt(db: DatabaseSync, bucket: string) {
  const now = Date.now();
  const take = db.prepare(`INSERT INTO login_limits(bucket, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET count = login_limits.count + 1
    WHERE login_limits.count < ? RETURNING count`);
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM login_limits WHERE expires_at <= ?").run(now);
    // Check per-account bucket first and roll back if either limit fails so retrying a locked account cannot drain the global bucket.
    const allowed = Boolean(take.get(bucket, now + 15 * 60_000, 8) && take.get("global", now + 60_000, 60));
    if (allowed) db.exec("COMMIT");
    else db.exec("ROLLBACK");
    return allowed;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export async function changeCredentials(token: string | undefined, input: { username: string; currentPassword: string; newPassword?: string }) {
  const username = normalizeUsername(input.username);
  const { currentPassword, newPassword } = input;
  if (!usernamePattern.test(username)) return "username";
  if (!currentPassword.length || currentPassword.length > MAX_PASSWORD_LENGTH || (newPassword !== undefined && !isNewPasswordLengthValid(newPassword))) return "password";
  const session = sessionUser(token);
  if (!session) return "session";
  if (username === session.username && newPassword === undefined) return "unchanged";

  const db = identity();
  const user = db.prepare("SELECT salt, password_hash FROM users WHERE id = ? AND username = ?").get(session.id, session.username);
  if (!user) return "session";
  if (!takeAuthAttempt(db, `user:${session.username}`)) return "limited";
  const actual = await passwordDigest(currentPassword, Buffer.from(String(user.salt), "hex"));
  if (!timingSafeEqual(actual, Buffer.from(String(user.password_hash), "hex"))) return "invalid";

  // A fresh hash also invalidates any in-flight sign-in using the previous credentials.
  const salt = randomBytes(16);
  const digest = await passwordDigest(newPassword ?? currentPassword, salt);
  db.exec("BEGIN IMMEDIATE");
  try {
    const active = sessionUser(token);
    const latest = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(session.id);
    if (active?.id !== session.id || active.username !== session.username || latest?.password_hash !== user.password_hash) {
      db.exec("ROLLBACK");
      return "session";
    }
    if (db.prepare("SELECT 1 FROM users WHERE username = ? AND id != ?").get(username, session.id)) {
      db.prepare("DELETE FROM login_limits WHERE bucket = ?").run(`user:${session.username}`);
      db.exec("COMMIT");
      return "duplicate";
    }
    db.prepare("UPDATE users SET username = ?, salt = ?, password_hash = ? WHERE id = ?").run(username, salt.toString("hex"), digest.toString("hex"), session.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(session.id);
    db.prepare("UPDATE codex_connectors SET token_hash = NULL, expires_at = NULL WHERE user_id = ?").run(session.id);
    db.prepare("UPDATE shared_quota_members SET token_hash = NULL, token_expires_at = NULL WHERE user_id = ?").run(session.id);
    db.prepare("DELETE FROM login_limits WHERE bucket IN (?, ?)").run(`user:${session.username}`, `user:${username}`);
    db.exec("COMMIT");
    return "ok";
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export async function login(username: string, password: string) {
  username = normalizeUsername(username);
  if (!usernamePattern.test(username) || !password.length || password.length > MAX_PASSWORD_LENGTH) return { status: "invalid" } as const;
  const db = identity();
  const now = Date.now();
  const user = db.prepare("SELECT id, salt, password_hash FROM users WHERE username = ?").get(username);
  // Always key by normalized username so existing and non-existing accounts share identical limit behavior.
  const bucket = `user:${username}`;
  if (!takeAuthAttempt(db, bucket)) return { status: "limited" } as const;

  const salt = user ? Buffer.from(String(user.salt), "hex") : dummySalt;
  const expected = user ? Buffer.from(String(user.password_hash), "hex") : dummyHash;
  const actual = await passwordDigest(password, salt);
  if (!timingSafeEqual(actual, expected) || !user) return { status: "invalid" } as const;
  const token = randomBytes(32).toString("base64url");
  // Insert only if the password hasn't changed while the hash was checked.
  const created = db.prepare(`INSERT INTO sessions(token_hash, user_id, expires_at)
    SELECT ?, id, ? FROM users WHERE id = ? AND password_hash = ?`).run(hashToken(token), now + sessionSeconds * 1000, user.id, user.password_hash);
  if (!created.changes) return { status: "invalid" } as const;
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  db.prepare("DELETE FROM login_limits WHERE bucket = ?").run(bucket);
  return { status: "ok", token } as const;
}
