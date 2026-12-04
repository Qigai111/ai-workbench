import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeIdentity, setLogin } from "@/db/identity";
import {
  createNewsSource,
  listNewsItems,
  listNewsSources,
  pruneNewsItems,
  togglePinNewsItem,
  upsertNewsItems,
} from "@/db/news";
import { saveSiteAiConfig } from "@/db/site-ai";
import { syncNewsFeeds } from "@/lib/news-sync";
import { assertSafeFeedUrl, parseFeedXml } from "@/lib/rss";

let tempDir = "";
const prevEnv: Record<string, string | undefined> = {};

beforeEach(async () => {
  prevEnv.AIW_DATA_DIR = process.env.AIW_DATA_DIR;
  prevEnv.AIW_MASTER_KEY = process.env.AIW_MASTER_KEY;
  prevEnv.AIW_FEED_PROXY_URL = process.env.AIW_FEED_PROXY_URL;
  tempDir = mkdtempSync(join(tmpdir(), "aiw-rss-"));
  process.env.AIW_DATA_DIR = tempDir;
  process.env.AIW_MASTER_KEY = randomBytes(32).toString("base64");
  delete process.env.AIW_FEED_PROXY_URL;
  closeIdentity();
  await setLogin("owner", "owner-pass-123");
});

afterEach(() => {
  closeIdentity();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

describe("rss parser and SSRF safety", () => {
  it("parses RSS 2.0 items with CDATA, HTML stripping, and deduplication", () => {
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>AI News</title>
      <item>
        <title><![CDATA[OpenAI Launches GPT-5 &amp; Codex]]></title>
        <link>https://openai.com/news/gpt-5</link>
        <guid>gpt-5-release</guid>
        <pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>
        <description><![CDATA[<p>Major coding <b>upgrade</b> with 50% lower latency.</p>]]></description>
      </item>
      <item>
        <title>Duplicate Entry</title>
        <link>https://openai.com/news/gpt-5</link>
        <guid>gpt-5-release</guid>
      </item>
    </channel></rss>`;

    const parsed = parseFeedXml(rss, "https://openai.com/news/rss.xml", Date.parse("2026-12-04T00:00:00Z"));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe("OpenAI Launches GPT-5 & Codex");
    expect(parsed[0].rawExcerpt).toBe("Major coding upgrade with 50% lower latency.");
    expect(parsed[0].publishedAt).toBe("2026-12-01T08:00:00.000Z");
  });

  it("parses Atom 1.0 entries including relative links", () => {
    const atom = `<?xml version="1.0" encoding="utf-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <id>tag:github.com,2008:Repository/1/v2.1.0</id>
        <title>Claude Code v2.1.0</title>
        <link rel="alternate" type="text/html" href="/anthropics/claude-code/releases/tag/v2.1.0" />
        <updated>2026-12-03T10:00:00Z</updated>
        <content type="html">&lt;p&gt;Added faster subagents.&lt;/p&gt;</content>
      </entry>
    </feed>`;

    const parsed = parseFeedXml(atom, "https://github.com/anthropics/claude-code/releases.atom", Date.parse("2026-12-04T00:00:00Z"));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].url).toBe("https://github.com/anthropics/claude-code/releases/tag/v2.1.0");
    expect(parsed[0].rawExcerpt).toBe("Added faster subagents.");
  });

  it("rejects localhost and private IP feed URLs", async () => {
    await expect(assertSafeFeedUrl("http://127.0.0.1:8080/rss")).rejects.toThrow(/非公网|禁止/);
    await expect(assertSafeFeedUrl("http://169.254.169.254/latest/meta-data")).rejects.toThrow(/非公网/);
    await expect(assertSafeFeedUrl("http://localhost/feed.xml")).rejects.toThrow(/禁止/);
    await expect(assertSafeFeedUrl("file:///etc/passwd")).rejects.toThrow(/HTTP/);
  });
});

describe("news sync, AI batch summary, and retention pruning", () => {
  it("syncs enabled sources, runs batch AI Chinese summary, and prunes old unpinned items", async () => {
    // Seed default sources and keep only a single custom test source enabled for deterministic check.
    const existing = listNewsSources();
    expect(existing.length).toBeGreaterThanOrEqual(5);

    const custom = createNewsSource({
      name: "Test Model Blog",
      category: "model_release",
      url: "https://models.example.com/rss.xml",
    });

    saveSiteAiConfig(1, {
      enabled: true,
      baseUrl: "https://relay.example.com/v1",
      apiKey: "sk-news-test-key-0001",
      model: "deepseek-chat",
      dailyUserLimit: 20,
    });

    const rssBody = `<rss version="2.0"><channel>
      <item>
        <title>DeepSeek V4 Released</title>
        <link>https://models.example.com/deepseek-v4</link>
        <guid>ds-v4</guid>
        <pubDate>Wed, 03 Dec 2026 08:00:00 GMT</pubDate>
        <description>Open-weight coding model with lower API cost.</description>
      </item>
    </channel></rss>`;

    const summary = await syncNewsFeeds({
      force: true,
      nowMs: Date.parse("2026-12-04T00:00:00Z"),
      fetchXml: async (url) => {
        if (url === custom.url) return rssBody;
        return "<rss version=\"2.0\"><channel></channel></rss>";
      },
      fetchAi: async (_url, init) => {
        const body = JSON.parse(String(init.body)) as { messages: Array<{ content: string }> };
        const items = JSON.parse(body.messages[1].content) as Array<{ id: number }>;
        return {
          status: 200,
          text: JSON.stringify({
            choices: [{
              message: {
                content: JSON.stringify({
                  items: items.map((it) => ({
                    id: it.id,
                    titleZh: "DeepSeek V4 正式发布",
                    summary: "开源权重编程模型发布，API 推理价格进一步下探，适合代码开发主力。",
                    tags: ["大模型发布", "开源", "编程"],
                  })),
                }),
              },
            }],
          }),
        };
      },
    });

    expect(summary.insertedItems).toBe(1);
    expect(summary.summarizedItems).toBe(1);

    const stored = listNewsItems({ category: "model_release" });
    expect(stored).toHaveLength(1);
    expect(stored[0].titleZh).toBe("DeepSeek V4 正式发布");
    expect(stored[0].aiStatus).toBe("done");
    expect(stored[0].aiTags).toContain("开源");

    // Verify 90-day pruning respects pinned items.
    upsertNewsItems(custom.id, "model_release", [
      { externalId: "old-unpinned", title: "Old Unpinned", url: "https://models.example.com/old1", publishedAt: "2026-06-01T00:00:00.000Z", rawExcerpt: "" },
      { externalId: "old-pinned", title: "Old Pinned", url: "https://models.example.com/old2", publishedAt: "2026-06-01T00:00:00.000Z", rawExcerpt: "" },
    ]);
    const oldPinned = listNewsItems({ category: "model_release" }).find((i) => i.externalId === "old-pinned")!;
    togglePinNewsItem(oldPinned.id, true);

    const pruned = pruneNewsItems(Date.parse("2026-12-04T00:00:00Z"), 90);
    expect(pruned).toBe(1);
    const remainingIds = listNewsItems({ category: "model_release" }).map((i) => i.externalId);
    expect(remainingIds).toContain("old-pinned");
    expect(remainingIds).not.toContain("old-unpinned");
  });
});
