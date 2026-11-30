import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const path = ".env.local";
const current = existsSync(path) ? readFileSync(path, "utf8") : "";
const existingKey = current.match(/^AIW_MASTER_KEY=([^\r\n]*)$/m)?.[1]?.trim() ?? "";
const hasKey = existingKey.length >= 20 && existingKey !== "generate-with-npm-run-keygen";
const lines = current.split(/\r?\n/).filter((line) => !line.startsWith("AIW_MASTER_KEY="));
lines.unshift(`AIW_MASTER_KEY=${hasKey ? existingKey : randomBytes(32).toString("base64")}`);
for (const [key, value] of [["AIW_TIMEZONE", "Asia/Shanghai"], ["AIW_SYNC_INTERVAL_MINUTES", "10"], ["AIW_ALLOW_PRIVATE_HOSTS", "false"]]) {
  if (!lines.some((line) => line.startsWith(`${key}=`))) lines.push(`${key}=${value}`);
}
writeFileSync(path, `${lines.filter(Boolean).join("\n")}\n`, { mode: 0o600 });
chmodSync(path, 0o600);
console.log(hasKey ? "Updated local defaults; retained the existing encryption key." : "Created .env.local with a private encryption key (mode 0600).");
