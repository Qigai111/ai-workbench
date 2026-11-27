import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { withWorkspace } from "@/lib/auth";

export const GET = withWorkspace(async () => new Response(await readFile(join(process.cwd(), ".env.example"), "utf8"), {
  headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
}));
