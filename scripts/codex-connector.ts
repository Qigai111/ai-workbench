import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readCodexAppServer } from "../src/lib/codex-app-server";
import { connectorMode, quotaReportSchema, reportPath, reportTokenPattern, type ConnectorMode } from "../src/lib/codex-connector";
import type { CodexSnapshot } from "../src/lib/types";

const settingsSchema = z.strictObject({
  origin: z.string(),
  token: z.string().regex(reportTokenPattern),
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  codexBin: z.string().refine(isAbsolute).nullable(),
});
type Settings = z.infer<typeof settingsSchema>;

function targetOrigin(value: string) {
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) {
    throw new Error("请输入 Workbench 的 HTTPS 根地址，隔离测试可用 http://127.0.0.1:端口 或 http://localhost:端口");
  }
  return url.origin;
}

function settingsPath(mode: ConnectorMode) {
  const directory = process.env.AIW_CODEX_CONNECTOR_DIR ?? join(homedir(), ".ai-workbench-codex");
  if (!isAbsolute(directory)) throw new Error("本机配对目录须为绝对路径");
  return join(directory, `${mode}.json`);
}

async function promptToken() {
  if (!process.stdin.isTTY || !process.stderr.isTTY) throw new Error("请在交互式终端输入 Workbench 上报凭据");
  const mutedOutput = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const prompt = createInterface({ input: process.stdin, output: mutedOutput, terminal: true, historySize: 0 });
  process.stderr.write("粘贴 Workbench 上报凭据（输入隐藏） ");
  try {
    const value = (await prompt.question("")).trim();
    if (!reportTokenPattern.test(value)) throw new Error("上报凭据格式无效");
    return value;
  } finally {
    prompt.close();
    process.stderr.write("\n");
  }
}

async function readSettings(mode: ConnectorMode) {
  try {
    const settings = settingsSchema.parse(JSON.parse(await readFile(settingsPath(mode), "utf8")));
    if (mode === "local" && !settings.fingerprint) throw new Error("missing fingerprint");
    return { ...settings, origin: targetOrigin(settings.origin) };
  } catch {
    throw new Error("本机配对配置缺失或无效，请在终端运行 setup");
  }
}

async function readLocalQuota(directory: string, settings: Settings) {
  const env: NodeJS.ProcessEnv = { NODE_ENV: "production" };
  // Preserve the member's own Codex home and keychain context. Do not pass Workbench
  // secrets, API keys or any transport selected by a model or MCP argument.
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(path|home|userprofile|appdata|localappdata|systemroot|windir|temp|tmp|tmpdir|lang|lc_all|codex_home|xdg_(config|data|cache|state|runtime)_home|xdg_runtime_dir|dbus_session_bus_address|https?_proxy|all_proxy|no_proxy|ssl_cert_(file|dir)|codex_ca_certificate)$/i.test(key)) env[key] = value;
  }
  const sample = await readCodexAppServer({
    executable: settings.codexBin ?? "codex",
    args: ["app-server", "--listen", "stdio://"],
    cwd: directory,
    env,
  }, { key: settings.token, expected: settings.fingerprint ?? undefined });
  if (sample.quota.tier?.toLowerCase() !== "plus") throw new Error("当前试点需要官方 Codex 使用个人 ChatGPT Plus 登录");
  return sample;
}

function fixture(sampledAt: number): CodexSnapshot {
  return {
    tier: "plus",
    limits: [{ id: "codex", name: null,
      primary: { usedPercent: 24, durationMinutes: 300, resetAt: new Date(sampledAt + 2 * 3600_000).toISOString() },
      secondary: { usedPercent: 42, durationMinutes: 10_080, resetAt: new Date(sampledAt + 3 * 86_400_000).toISOString() },
    }],
    credits: null,
  };
}

async function sync(mode: ConnectorMode) {
  const settings = await readSettings(mode);
  const quota = mode === "mock" ? fixture(Date.now()) : (await readLocalQuota(dirname(settingsPath(mode)), settings)).quota;
  const sampledAt = new Date().toISOString();
  const report = quotaReportSchema.safeParse({
    version: 1,
    mode,
    eventId: randomUUID(),
    sampledAt,
    quota: {
      plan: "plus",
      limits: quota.limits.filter(({ id }) => /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id)).slice(0, 16)
        .map(({ id, primary, secondary }) => ({ id, primary, secondary })),
      credits: quota.credits,
    },
  });
  if (!report.success) throw new Error("官方额度与快照协议不兼容");
  const response = await fetch(new URL(reportPath, settings.origin), {
    method: "POST",
    headers: { authorization: `Bearer ${settings.token}`, "content-type": "application/json" },
    body: JSON.stringify(report.data),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => { throw new Error("无法连接配对的 Workbench 接收端"); });
  // The report endpoint's HTTP status is the receipt. Neither response data nor
  // raw provider responses should reach the model or local task history.
  await response.body?.cancel().catch(() => {});
  if (response.status === 401) throw new Error("Workbench 上报授权已失效、被撤销或模式不匹配，请重新配对");
  if (response.status === 404) throw new Error("Workbench 接收端未启用或地址有误");
  if (response.status !== 200 && response.status !== 201) throw new Error(`Workbench 拒收额度快照（HTTP ${response.status}）`);
  return { status: response.status === 201 ? "stored" : "ignored", sampledAt };
}

async function setup(mode: ConnectorMode, origin: string, codexBin?: string) {
  if (codexBin && (mode === "mock" || !isAbsolute(codexBin))) throw new Error("本机 Codex CLI 路径须为绝对路径");
  const settings: Settings = { origin: targetOrigin(origin), token: await promptToken(), fingerprint: null, codexBin: codexBin ?? null };
  const file = settingsPath(mode);
  const directory = dirname(file);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (mode === "local") {
    const { fingerprint } = await readLocalQuota(directory, settings);
    if (!fingerprint) throw new Error("无法绑定本机 Codex 账户");
    settings.fingerprint = fingerprint;
  }
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(settings), { mode: 0o600, flag: "wx" });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log("配对配置已保存。运行 sync 可验证上报。");
}

async function serve(mode: ConnectorMode) {
  const server = new McpServer({ name: "ai-workbench-codex-quota", version: "0.1.0" });
  let running = false;
  server.registerTool("sync_codex_quota", {
    description: "读取配对的 Codex 额度并上报到 Workbench。仅返回上报状态和采样时间。",
    inputSchema: z.strictObject({}),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  }, async () => {
    if (running) return { isError: true, content: [{ type: "text", text: "已有同步正在运行" }] };
    running = true;
    try {
      return { content: [{ type: "text", text: JSON.stringify(await sync(mode)) }] };
    } catch (error) {
      return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "同步失败" }] };
    } finally {
      running = false;
    }
  });
  await server.connect(new StdioServerTransport());
}

try {
  const [command, modeArg, origin, codexBin, ...extra] = process.argv.slice(2);
  const mode = connectorMode.safeParse(modeArg);
  if (!mode.success || extra.length || (command === "setup" ? !origin : origin !== undefined)) {
    throw new Error("用法：setup <mock|local> <Workbench 根地址> [Codex CLI 绝对路径]、sync <mock|local> 或 mcp <mock|local>");
  }
  if (command === "setup") await setup(mode.data, origin, codexBin);
  else if (command === "sync") console.log(JSON.stringify(await sync(mode.data)));
  else if (command === "mcp") await serve(mode.data);
  else throw new Error("未知命令，请使用 setup、sync 或 mcp");
} catch (error) {
  console.error(error instanceof Error ? error.message : "操作失败");
  process.exitCode = 1;
}
