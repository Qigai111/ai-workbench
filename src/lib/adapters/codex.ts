import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { dataDirectory } from "@/lib/paths";
import type { CodexQuotaWindow, CodexSnapshot } from "@/lib/types";

const windowSchema = z.object({
  usedPercent: z.unknown().optional(),
  windowDurationMins: z.unknown().optional(),
  resetsAt: z.unknown().optional(),
});
const bucketSchema = z.object({
  limitId: z.string().trim().min(1).max(100).nullish(),
  limitName: z.string().trim().min(1).max(120).nullish(),
  planType: z.string().trim().min(1).max(60).nullish(),
  primary: z.unknown().optional(),
  secondary: z.unknown().optional(),
  credits: z.unknown().optional(),
});
const responseSchema = z.object({
  rateLimits: z.unknown().optional(),
  rateLimitsByLimitId: z.record(z.string().min(1).max(100), z.unknown()).nullish(),
});
const creditSchema = z.object({ balance: z.unknown().optional(), unlimited: z.unknown().optional() });

function parseWindow(value: unknown): CodexQuotaWindow | null {
  const window = windowSchema.safeParse(value).data;
  if (!window) return null;
  const percent = z.number().min(0).max(100).safeParse(window.usedPercent).data ?? null;
  const duration = z.number().int().positive().safeParse(window.windowDurationMins).data ?? null;
  const seconds = z.number().int().positive().safeParse(window.resetsAt).data;
  const reset = seconds === undefined ? null : new Date(seconds * 1000);
  const resetAt = reset && Number.isFinite(reset.getTime()) ? reset.toISOString() : null;
  return percent === null && resetAt === null ? null : { usedPercent: percent, durationMinutes: duration, resetAt };
}

export function parseCodexUsage(value: unknown, accountTier: unknown): CodexSnapshot {
  const result = responseSchema.safeParse(value).data;
  if (!result) throw new Error("Codex 返回了无法识别的用量数据");

  const legacy = bucketSchema.safeParse(result.rateLimits).data;
  const buckets = new Map<string, z.infer<typeof bucketSchema>>();
  if (legacy) buckets.set(legacy.limitId ?? "codex", legacy);
  for (const [key, raw] of Object.entries(result.rateLimitsByLimitId ?? {})) {
    const bucket = bucketSchema.safeParse(raw).data;
    if (bucket) buckets.set(bucket.limitId ?? key, bucket);
  }
  if (buckets.size === 0) throw new Error("Codex 返回了无法识别的用量数据");

  const limits: CodexSnapshot["limits"] = [];
  for (const [id, bucket] of buckets) {
    const primary = parseWindow(bucket.primary);
    const secondary = parseWindow(bucket.secondary);
    if (primary || secondary) limits.push({ id, name: bucket.limitName ?? null, primary, secondary });
  }
  const main = buckets.get("codex");
  const credits = creditSchema.safeParse(main?.credits ?? legacy?.credits).data;
  const balance = z.string().trim().max(40).regex(/^-?\d+(?:\.\d+)?$/).safeParse(credits?.balance).data ?? null;
  const unlimited = z.boolean().safeParse(credits?.unlimited).data ?? null;
  const tier = main?.planType ?? legacy?.planType ?? z.string().trim().min(1).max(60).safeParse(accountTier).data ?? null;
  return { tier, limits, credits: balance !== null || unlimited === true ? { balance, unlimited } : null };
}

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
  const { executable, args, cwd, env } = codexCommand(accountId, ["app-server", "--listen", "stdio://"]);
  const detached = process.platform !== "win32";
  const child = spawn(executable, args, { cwd, env, detached, stdio: ["pipe", "pipe", "ignore"] });

  return new Promise((resolve, reject) => {
    let pending = "";
    let bytes = 0;
    let nextId = 1;
    let tier: unknown;
    let settled = false;
    function finish(result: CodexSnapshot | Error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdin.destroy();
      child.stdout.destroy();
      if (detached && child.pid) {
        // The npm CLI can wrap the native executable in a child process.
        try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
      } else child.kill("SIGKILL");
      if (result instanceof Error) reject(result);
      else resolve(result);
    }
    const send = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
    const timer = setTimeout(() => finish(new Error("Codex 用量查询超时")), 18_000);

    child.on("error", () => finish(new Error("无法启动 Codex CLI，请确认服务器已安装 Codex")));
    child.on("close", () => finish(new Error("Codex CLI 提前退出，请检查安装版本和授权状态")));
    child.stdin.on("error", () => finish(new Error("Codex CLI 连接中断")));
    child.stdout.on("error", () => finish(new Error("Codex CLI 连接中断")));
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      bytes += Buffer.byteLength(chunk);
      if (bytes > 1_000_000) return finish(new Error("Codex 用量响应超出大小限制"));
      const lines = (pending + chunk).split("\n");
      pending = lines.pop() ?? "";
      try {
        for (const line of lines) {
          if (!line.trim()) continue;
          const message = JSON.parse(line);
          if (message?.id !== nextId || message.method) continue;
          if (message.error || !message.result) throw new Error({
            1: "Codex CLI 初始化失败，请检查安装版本",
            2: "Codex CLI 无法读取登录状态，请重新完成设备授权",
            3: "Codex 用量读取失败，请检查网络和 ChatGPT 授权",
          }[nextId]);
          if (nextId === 1) {
            nextId = 2;
            send({ method: "initialized", params: {} });
            send({ method: "account/read", id: 2, params: { refreshToken: false } });
          } else if (nextId === 2) {
            const account = message.result.account;
            if (account?.type !== "chatgpt") throw new Error("请使用 ChatGPT 账户重新完成 Codex 设备授权");
            tier = account.planType;
            nextId = 3;
            send({ method: "account/rateLimits/read", id: 3 });
          } else {
            return finish(parseCodexUsage(message.result, tier));
          }
        }
      } catch (error) {
        finish(error instanceof Error && !(error instanceof SyntaxError) ? error : new Error("Codex CLI 返回了无效的协议消息"));
      }
    });
    send({ method: "initialize", id: 1, params: { clientInfo: { name: "ai_workbench", title: "AI Workbench", version: "0.1.0" } } });
  });
}
