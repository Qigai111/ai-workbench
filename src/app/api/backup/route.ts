import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { backup } from "node:sqlite";
import { getDb } from "@/db/client";
import { withWorkspace } from "@/lib/auth";
import { backupDirectory } from "@/lib/paths";
import { assertSameOrigin } from "@/lib/validation";

const running = new Map<string, Promise<string>>();

async function backupWorkspace(directory: string) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const name = `workbench-${new Date().toISOString().replaceAll(/[:.]/g, "-")}-${randomUUID()}.db`;
  const temporary = join(directory, `.${name}.tmp`);
  const handle = await open(temporary, "wx", 0o600);
  try {
    await handle.close();
    await backup(getDb(), temporary);
    await rename(temporary, join(directory, name));
  } finally { await rm(temporary, { force: true }); }
  const snapshots = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && /^workbench-[\dTZ-]+-[\da-f-]{36}\.db$/.test(entry.name))
    .map((entry) => entry.name).sort().reverse();
  for (const old of snapshots.slice(14)) await rm(join(directory, old), { force: true });
  return name;
}

export const POST = withWorkspace(async (request) => {
  try { assertSameOrigin(request); } catch { return Response.json({ error: "请求来源无效" }, { status: 403 }); }
  try {
    const directory = join(backupDirectory(), "manual");
    let pending = running.get(directory);
    if (!pending) {
      pending = backupWorkspace(directory).finally(() => running.delete(directory));
      running.set(directory, pending);
    }
    return Response.json({ ok: true, file: await pending });
  } catch { return Response.json({ error: "工作区备份失败，请检查备份目录的权限和磁盘空间。" }, { status: 500 }); }
});
