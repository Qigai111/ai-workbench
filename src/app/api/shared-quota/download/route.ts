import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { withWorkspace } from "@/lib/auth";
import { buildZip, type ZipEntryInput } from "@/lib/zip";

export const runtime = "nodejs";

async function collectFiles(rootDir: string, currentDir: string, entries: ZipEntryInput[]): Promise<void> {
  const dirents = await readdir(currentDir, { withFileTypes: true });
  dirents.sort((a, b) => a.name.localeCompare(b.name));
  for (const item of dirents) {
    if (item.name.startsWith(".") || item.name === "node_modules") continue;
    const full = join(currentDir, item.name);
    if (item.isDirectory()) {
      await collectFiles(rootDir, full, entries);
    } else if (item.isFile()) {
      const [raw, info] = await Promise.all([readFile(full), stat(full)]);
      const rel = relative(rootDir, full).replace(/\\/g, "/");
      const isPs1 = rel.endsWith(".ps1");
      const hasBom = raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
      const data = isPs1 && !hasBom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), raw]) : raw;
      entries.push({
        name: `ai-workbench-agy-quota-sync/${rel}`,
        data,
        executable: rel.endsWith(".sh") || rel.endsWith(".mjs"),
        mtime: info.mtime,
      });
    }
  }
}

export const GET = withWorkspace(async () => {
  const pkgRoot = join(process.cwd(), "scripts", "agy-quota-sync");
  const entries: ZipEntryInput[] = [];
  try {
    await collectFiles(pkgRoot, pkgRoot, entries);
  } catch {
    return Response.json({ error: "客户端同步包不可用" }, { status: 404 });
  }
  if (!entries.length) {
    return Response.json({ error: "客户端同步包为空" }, { status: 404 });
  }
  const archive = buildZip(entries);
  return new Response(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="ai-workbench-agy-quota-sync.zip"',
      "Content-Length": String(archive.length),
      "X-Content-Type-Options": "nosniff",
    },
  });
});
