import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { Agent, ProxyAgent, fetch as dispatchFetch, type RequestInit as DispatchOptions } from "undici";
import ipaddr from "ipaddr.js";

export interface ParsedFeedItem {
  externalId: string;
  title: string;
  url: string;
  publishedAt: string;
  rawExcerpt: string;
}

const isPublicAddress = (value: string) => ipaddr.process(value).range() === "unicast";

export async function assertSafeFeedUrl(urlValue: string) {
  const url = new URL(urlValue);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("订阅源仅支持 HTTP 或 HTTPS 协议");
  }
  if (url.username || url.password) {
    throw new Error("订阅源地址不能包含账号或密码");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new Error("禁止抓取本机或局域网地址");
  }
  if (process.env.AIW_FEED_PROXY_URL?.trim()) {
    return null;
  }
  const literal = isIP(hostname);
  const addresses = literal ? [{ address: hostname, family: literal }] : await lookup(hostname, { all: true, order: "verbatim" });
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error("订阅源解析到非公网地址，已拒绝连接");
  }
  return addresses;
}

export async function fetchFeedXml(initialUrl: string, maxRedirects = 3): Promise<string> {
  const proxyUrl = process.env.AIW_FEED_PROXY_URL?.trim() || "";
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const addresses = await assertSafeFeedUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    let dispatcher: Agent | ProxyAgent | undefined;

    try {
      if (proxyUrl) {
        dispatcher = new ProxyAgent(proxyUrl);
      } else if (addresses) {
        dispatcher = new Agent({
          connect: {
            autoSelectFamily: true,
            lookup: (_hostname, options, callback) => {
              const selected = options.family ? addresses.filter(({ family }) => family === options.family) : addresses;
              if (!selected.length) return callback(Object.assign(new Error("源站无可用公网地址"), { code: "ENOTFOUND" }), "", 0);
              if (options.all) return callback(null, selected);
              callback(null, selected[0].address, selected[0].family);
            },
          },
        });
      }

      const init: RequestInit = {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1",
          "User-Agent": "ai-workbench-feed/0.1 (+https://github.com)",
        },
      };

      const response = dispatcher
        ? await dispatchFetch(currentUrl, { ...(init as DispatchOptions), dispatcher })
        : await fetch(currentUrl, init);

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location || hop === maxRedirects) {
          throw new Error("订阅源重定向次数过多或缺少跳转地址");
        }
        currentUrl = new URL(location, currentUrl).href;
        continue;
      }

      if (response.status < 200 || response.status >= 300) {
        await response.body?.cancel();
        throw new Error(`源站返回 HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      let xml = "";
      let size = 0;
      if (reader) {
        const decoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 512 * 1024) {
            await reader.cancel();
            break;
          }
          xml += decoder.decode(value, { stream: true });
        }
        xml += decoder.decode();
      }
      return xml;
    } finally {
      clearTimeout(timer);
      if (dispatcher) await dispatcher.close();
    }
  }

  throw new Error("订阅源抓取失败");
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function stripHtml(input: string): string {
  return decodeXmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readTag(block: string, names: string[]): string {
  for (const name of names) {
    const escaped = name.replace(":", "\\:");
    const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i");
    const match = block.match(regex);
    if (match && match[1].trim()) return match[1].trim();
  }
  return "";
}

function readAtomLink(block: string): string {
  const linkTags = [...block.matchAll(/<link\b([^>]*?)(?:\/>|>([\s\S]*?)<\/link>)/gi)];
  let fallback = "";
  for (const match of linkTags) {
    const attrs = match[1] ?? "";
    const inner = match[2]?.trim() ?? "";
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const href = decodeXmlEntities(hrefMatch?.[1] ?? hrefMatch?.[2] ?? inner).trim();
    if (!href) continue;
    const relMatch = attrs.match(/\brel\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const rel = (relMatch?.[1] ?? relMatch?.[2] ?? "alternate").toLowerCase();
    if (rel === "alternate") return href;
    if (!fallback) fallback = href;
  }
  return fallback;
}

function safeItemUrl(raw: string, fallbackBase?: string): string | null {
  const clean = decodeXmlEntities(raw).trim();
  if (!clean) return null;
  try {
    const resolved = fallbackBase ? new URL(clean, fallbackBase) : new URL(clean);
    if (!["http:", "https:"].includes(resolved.protocol)) return null;
    if (resolved.username || resolved.password) return null;
    return resolved.href;
  } catch {
    return null;
  }
}

function normalizePublishedAt(raw: string, nowMs: number): string {
  const clean = stripHtml(raw);
  if (!clean) return new Date(nowMs).toISOString();
  const parsed = Date.parse(clean);
  if (!Number.isFinite(parsed)) return new Date(nowMs).toISOString();
  // Cap minor clock skew in feeds to +1 day max.
  const clamped = Math.min(parsed, nowMs + 86_400_000);
  return new Date(clamped).toISOString();
}

export function parseFeedXml(xml: string, fallbackBaseUrl?: string, nowMs = Date.now()): ParsedFeedItem[] {
  const results: ParsedFeedItem[] = [];
  const seen = new Set<string>();

  const rssItems = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map((m) => ({ kind: "rss" as const, body: m[1] }));
  const atomEntries = rssItems.length
    ? []
    : [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].map((m) => ({ kind: "atom" as const, body: m[1] }));
  const blocks = rssItems.length ? rssItems : atomEntries;

  for (const block of blocks) {
    const rawTitle = readTag(block.body, ["title"]);
    const title = stripHtml(rawTitle).slice(0, 220);
    if (!title) continue;

    const rawLink = block.kind === "rss"
      ? readTag(block.body, ["link"]) || readAtomLink(block.body)
      : readAtomLink(block.body) || readTag(block.body, ["link"]);
    const url = safeItemUrl(rawLink, fallbackBaseUrl);
    if (!url) continue;

    const rawGuid = stripHtml(readTag(block.body, ["guid", "id"]));
    const externalSeed = rawGuid || url;
    const externalId = createHash("sha256").update(externalSeed).digest("hex").slice(0, 32);
    if (seen.has(externalId)) continue;
    seen.add(externalId);

    const rawDate = readTag(block.body, ["pubDate", "published", "updated", "dc:date"]);
    const publishedAt = normalizePublishedAt(rawDate, nowMs);

    const rawDesc = readTag(block.body, ["description", "summary", "content:encoded", "content"]);
    const rawExcerpt = stripHtml(rawDesc).slice(0, 700);

    results.push({
      externalId,
      title,
      url,
      publishedAt,
      rawExcerpt,
    });
  }

  return results;
}
