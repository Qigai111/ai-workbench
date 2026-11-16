import { mkdirSync } from "node:fs";
import { join } from "node:path";

export function dataDirectory(): string {
  const path = join(process.cwd(), "data");
  mkdirSync(path, { recursive: true, mode: 0o700 });
  return path;
}

export function backupDirectory(): string {
  const path = join(process.cwd(), "backups");
  mkdirSync(path, { recursive: true, mode: 0o700 });
  return path;
}
