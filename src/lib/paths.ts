import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { workspaceId } from "@/lib/workspace";

function privateDirectory(path: string): string {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  return path;
}

export function dataRoot(): string {
  return privateDirectory(process.env.AIW_DATA_DIR || join(process.cwd(), "data"));
}

export function dataDirectory(): string {
  const id = workspaceId();
  return id === 1 ? dataRoot() : privateDirectory(join(dataRoot(), "workspaces", String(id)));
}

export function backupDirectory(): string {
  const root = process.env.AIW_BACKUP_DIR || join(process.cwd(), "backups");
  const id = workspaceId();
  return privateDirectory(id === 1 ? root : join(root, "workspaces", String(id)));
}
