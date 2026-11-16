import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function isPrivateAddress(address: string): boolean {
  const normalized = address.toLowerCase().replace(/^::ffff:/, "");
  if (isIP(normalized) === 4) {
    const [a, b] = normalized.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  return normalized === "::1" || normalized === "::" || normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80:");
}

export async function assertSafeTarget(urlValue: string): Promise<void> {
  const url = new URL(urlValue);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("站点地址只能使用 HTTP 或 HTTPS");
  if (process.env.AIW_ALLOW_PRIVATE_HOSTS === "true") return;
  if (url.hostname === "localhost" || url.hostname.endsWith(".localhost") || url.hostname.endsWith(".local")) throw new Error("默认禁止访问本机或局域网地址");
  const literal = isIP(url.hostname);
  const addresses = literal ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some(({ address }) => isPrivateAddress(address))) throw new Error("站点地址解析到本机或私有网络，已拒绝连接");
}

export async function fetchJson(url: string, init: RequestInit = {}): Promise<{ status: number; data: unknown }> {
  await assertSafeTarget(url);
  return fetchJsonRaw(url, init);
}

/** Fetch from a hardcoded external URL without SSRF checking. */
export async function fetchJsonExternal(url: string, init: RequestInit = {}): Promise<{ status: number; data: unknown }> {
  return fetchJsonRaw(url, init);
}

async function fetchJsonRaw(url: string, init: RequestInit): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, {
      ...init,
      redirect: "error",
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "ai-workbench/0.1", ...(init.headers || {}) },
    });
    const reader = response.body?.getReader();
    let text = "";
    let size = 0;
    if (reader) {
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1_000_000) {
          await reader.cancel();
          throw new Error("站点响应超过 1 MB 限制");
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    }
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 500) }; }
    return { status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export function apiUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

export function bearer(secret: string): HeadersInit {
  return { Authorization: `Bearer ${secret}` };
}

export function dataOf(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") return {};
  const record = value as Record<string, unknown>;
  if (record.data && typeof record.data === "object") return record.data as Record<string, unknown>;
  return record;
}

export function responseSucceeded(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.success !== false && record.data !== null && record.data !== undefined;
}

export function responseMessage(value: unknown): string {
  if (!value || typeof value !== "object") return "站点返回无效响应";
  const message = (value as Record<string, unknown>).message;
  return typeof message === "string" ? message.slice(0, 180) : "站点请求失败";
}

export function numberOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Math.round(Number(value));
  return null;
}
