import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeDb, getDb } from "@/db/client";
import { closeIdentity, findWorkspaceId } from "@/db/identity";
import { acquireSyncLock, clearCodexUsage, queueSyncRequest, releaseSyncLock } from "@/db/repositories";
import { codexCommand, hasCodexLogin } from "@/lib/adapters/codex";
import { inWorkspace } from "@/lib/workspace";

try {
  const [action, username, id] = process.argv.slice(2);
  const accountId = Number(id);
  if ((action !== "login" && action !== "logout") || !username || !Number.isSafeInteger(accountId) || accountId < 1) {
    throw new Error("用法：npm run codex -- <login|logout> <工作台用户名> <账户编号>");
  }
  const workspace = findWorkspaceId(username);
  if (!workspace) throw new Error("工作台用户不存在");
  inWorkspace(workspace, () => {
    const account = getDb().prepare("SELECT archived_at FROM accounts WHERE id = ? AND adapter = 'codex'").get(accountId);
    if (!account || (action === "login" && account.archived_at !== null)) throw new Error("该工作区没有可操作的 Codex 账户");
    const lockOwner = randomUUID();
    if (!acquireSyncLock(accountId, 16 * 60, lockOwner)) throw new Error("账户正在同步或授权，请稍后再试");
    try {
      if (action === "login" || hasCodexLogin(accountId)) {
        const { executable, args, cwd, env } = codexCommand(accountId, action === "login" ? ["login", "--device-auth"] : ["logout"]);
        const result = spawnSync(executable, args, { cwd, env, stdio: "inherit", timeout: 15 * 60_000, killSignal: "SIGKILL" });
        if ((result.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") throw new Error("请先在服务器上安装 Codex CLI");
        if (result.status !== 0) throw new Error(action === "login" ? "Codex 设备授权未完成" : "Codex 退出登录失败");
      }
      clearCodexUsage(accountId);
      if (action === "login") queueSyncRequest(accountId);
      console.log(action === "login" ? "Codex 已授权。Worker 将自动读取额度和积分余额。" : "已退出工作台的 Codex 授权并清除额度快照。");
    } finally {
      releaseSyncLock(accountId, lockOwner);
    }
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : "Codex 授权操作失败");
  process.exitCode = 1;
} finally {
  closeIdentity();
  closeDb();
}
