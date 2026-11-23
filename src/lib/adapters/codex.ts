import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { dataDirectory } from "@/lib/paths";
import { readCodexAppServer } from "@/lib/codex-app-server";
import type { CodexSnapshot } from "@/lib/types";

export { parseCodexUsage } from "@/lib/codex-app-server";

function codexDirectory(accountId: number) {
  if (!Number.isSafeInteger(accountId) || accountId < 1) throw new Error("Codex 账户编号无效");
  return resolve(dataDirectory(), "codex", String(accountId));
}

export function hasCodexLogin(accountId: number) {
  return existsSync(join(codexDirectory(accountId), "auth.json"));
}

export function codexCommand(accountId: number, args: string[]) {
  const cwd = codexDirectory(accountId);
  mkdirSync(cwd, { recursive: true, mode: 0o700 });
  // Only inherit process settings needed by the CLI; keep Workbench secrets and other providers' keys out.
  const env: NodeJS.ProcessEnv = { CODEX_HOME: cwd, NODE_ENV: process.env.NODE_ENV || "production" };
  for (const key of ["PATH", "HOME", "LANG", "LC_ALL", "TERM", "HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "NO_PROXY", "https_proxy", "http_proxy", "all_proxy", "no_proxy", "SSL_CERT_FILE", "SSL_CERT_DIR"]) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  return { executable: process.env.AIW_CODEX_BIN || "codex", args: ["-c", 'cli_auth_credentials_store="file"', ...args], cwd, env };
}

export async function readCodexUsage(accountId: number): Promise<CodexSnapshot> {
  if (!hasCodexLogin(accountId)) throw new Error("请先在工作台服务器上完成 Codex 设备授权");
  const { quota } = await readCodexAppServer(codexCommand(accountId, ["app-server", "--listen", "stdio://"]));
  return quota;
}
