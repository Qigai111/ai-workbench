import { afterEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

const previousKey = process.env.AIW_MASTER_KEY;

afterEach(() => {
  if (previousKey === undefined) delete process.env.AIW_MASTER_KEY;
  else process.env.AIW_MASTER_KEY = previousKey;
});

describe("credential encryption", () => {
  it("round-trips with AES-GCM and uses a fresh nonce", () => {
    process.env.AIW_MASTER_KEY = Buffer.alloc(32, 7).toString("base64");
    const first = encryptSecret("relay-secret-test");
    const second = encryptSecret("relay-secret-test");
    expect(decryptSecret(first)).toBe("relay-secret-test");
    expect(first).not.toBe(second);
    expect(first).not.toContain("relay-secret-test");
  });

  it("rejects missing or malformed keys", () => {
    process.env.AIW_MASTER_KEY = Buffer.alloc(8).toString("base64");
    expect(() => encryptSecret("secret")).toThrow("32 字节");
  });
});
