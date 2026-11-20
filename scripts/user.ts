import { spawnSync } from "node:child_process";
import { closeIdentity, setLogin } from "@/db/identity";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

const [action, username] = process.argv.slice(2);

function readPassword() {
  if (!process.stdin.isTTY) {
    return new Promise<string>((resolve, reject) => {
      let input = "";
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", (chunk: string) => { input += chunk; });
      process.stdin.on("error", reject);
      process.stdin.on("end", () => resolve(input.replace(/\r?\n$/, "")));
    });
  }
  const read = spawnSync("bash", ["-c", `IFS= read -r -s -p "密码（至少 ${MIN_PASSWORD_LENGTH} 个字符）: " p && printf %s "$p"`, "read-password"], { stdio: ["inherit", "pipe", "inherit"], encoding: "utf8" });
  process.stderr.write("\n");
  if (read.status !== 0) throw new Error("无法读取密码");
  return read.stdout;
}

try {
  if ((action !== "add" && action !== "reset") || !username) throw new Error("用法：npm run user -- add <用户名> 或 npm run user -- reset <用户名>");
  const id = await setLogin(username, await readPassword(), action === "reset");
  console.log(action === "reset" ? `密码已更新，旧会话已撤销。` : id === 1 ? "首位用户已创建，沿用已有工作台数据。" : "用户及独立工作区已创建。");
} catch (error) {
  console.error(error instanceof Error ? error.message : "账户操作失败");
  process.exitCode = 1;
} finally {
  closeIdentity();
}
