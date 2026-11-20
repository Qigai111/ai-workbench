import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { dataRoot } from "@/lib/paths";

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
  `);
  identityDb = db;
  return db;
}

export function closeIdentity() {
  identityDb?.close();
  identityDb = undefined;
}

export function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

export function workspaceIds(): number[] {
  return identity().prepare("SELECT id FROM users ORDER BY id").all().map(({ id }) => Number(id));
}

export function listWorkspaceUsers(): { id: number; username: string }[] {
  return identity().prepare("SELECT id, username FROM users ORDER BY id").all()
    .map(({ id, username }) => ({ id: Number(id), username: String(username) }));
}

export function findWorkspaceId(username: string): number | null {
  const user = identity().prepare("SELECT id FROM users WHERE username = ?").get(normalizeUsername(username));
  return user ? Number(user.id) : null;
}

export async function setLogin(username: string, password: string, reset = false) {
  username = normalizeUsername(username);
  if (!usernamePattern.test(username)) throw new Error("用户名须为 3–40 位字母、数字、点、短横线或下划线，并以字母或数字开头");
  if (password.length < 12 || password.length > 256) throw new Error("密码须为 12–256 个字符");
  const salt = randomBytes(16);
  const hash = await passwordDigest(password, salt);
  const db = identity();
  db.exec("BEGIN IMMEDIATE");
  try {
    if (reset) {
      const result = db.prepare("UPDATE users SET salt = ?, password_hash = ? WHERE username = ?").run(salt.toString("hex"), hash.toString("hex"), username);
      if (!result.changes) throw new Error("找不到用户");
      db.prepare("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ?)").run(username);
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

const validToken = (token: string | undefined): token is string => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);

export function sessionUser(token: string | undefined) {
  if (!validToken(token)) return null;
  const row = identity().prepare(`SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).get(hashToken(token), Date.now());
  return row ? { id: Number(row.id), username: String(row.username) } : null;
}

export function revokeSession(token: string | undefined) {
  if (validToken(token)) identity().prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

export async function login(username: string, password: string) {
  username = normalizeUsername(username);
  if (!usernamePattern.test(username) || !password.length || password.length > 256) return { status: "invalid" } as const;
  const db = identity();
  const now = Date.now();
  const user = db.prepare("SELECT id, salt, password_hash FROM users WHERE username = ?").get(username);
  const bucket = user ? `user:${username}` : "unknown";
  const take = db.prepare(`INSERT INTO login_limits(bucket, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET count = login_limits.count + 1
    WHERE login_limits.count < ? RETURNING count`);
  db.exec("BEGIN IMMEDIATE");
  let allowed: boolean;
  try {
    db.prepare("DELETE FROM login_limits WHERE expires_at <= ?").run(now);
    allowed = Boolean(take.get("global", now + 60_000, 60) && take.get(bucket, now + 15 * 60_000, user ? 8 : 30));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  if (!allowed) return { status: "limited" } as const;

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
