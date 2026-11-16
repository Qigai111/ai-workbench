import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function masterKey(): Buffer {
  const encoded = process.env.AIW_MASTER_KEY;
  if (!encoded) throw new Error("缺少 AIW_MASTER_KEY，请运行 npm run keygen 并写入 .env.local");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new Error("AIW_MASTER_KEY 必须是 32 字节 base64 密钥");
  return key;
}

export function encryptSecret(plaintext: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function decryptSecret(payload: string): string {
  const bytes = Buffer.from(payload, "base64");
  if (bytes.length < 29) throw new Error("凭据密文格式无效");
  const decipher = createDecipheriv("aes-256-gcm", masterKey(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}
