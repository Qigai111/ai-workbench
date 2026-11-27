import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { withWorkspace } from "@/lib/auth";
import { codexConnectorEnabled } from "@/lib/codex-connector";

export const runtime = "nodejs";

export const GET = withWorkspace(async () => {
  if (!codexConnectorEnabled()) return Response.json({ error: "Codex 本机同步试点尚未启用" }, { status: 404 });
  const script = await readFile(join(process.cwd(), "scripts", "codex-connector.windows.ps1"));
  // Windows PowerShell 5.1 needs a UTF-8 BOM for the Chinese prompts.
  return new Response(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), script]), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ai-workbench-codex-quota.ps1"',
      "X-Content-Type-Options": "nosniff",
    },
  });
});
