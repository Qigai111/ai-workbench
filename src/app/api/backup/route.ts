import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { existsSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { getDb } from "@/db/client";
import { backupDirectory, dataDirectory } from "@/lib/paths";
import { assertSameOrigin } from "@/lib/validation";

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const source = join(dataDirectory(), "workbench.db");
    if (!existsSync(source)) throw new Error("数据库尚未创建");
    const target = join(backupDirectory(), `workbench-${new Date().toISOString().replaceAll(/[:.]/g, "-")}.db`);
    getDb().exec(`VACUUM INTO ${sqlString(target)}`);
    const files = readdirSync(backupDirectory()).filter((file) => file.startsWith("workbench-") && file.endsWith(".db")).sort().reverse();
    for (const file of files.slice(14)) unlinkSync(join(backupDirectory(), file));
    return NextResponse.json({ ok: true, file: target });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "备份失败" }, { status: 400 });
  }
});
