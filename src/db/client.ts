import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { dataDirectory } from "@/lib/paths";

let database: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (database) return database;
  const dir = dataDirectory();
  const db = new DatabaseSync(join(dir, "workbench.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL);");
  const migrationPath = join(process.cwd(), "src/db/migrations");
  const migrations = readdirSync(migrationPath).filter((name) => name.endsWith(".sql")).sort();
  for (const name of migrations) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const alreadyApplied = db.prepare("SELECT 1 FROM _migrations WHERE name = ?").get(name);
      if (!alreadyApplied) {
        db.exec(readFileSync(join(migrationPath, name), "utf8"));
        db.prepare("INSERT INTO _migrations(name, applied_at) VALUES (?, ?)").run(name, new Date().toISOString());
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();
      throw error;
    }
  }
  database = db;
  return db;
}

export function closeDb(): void {
  database?.close();
  database = null;
}
