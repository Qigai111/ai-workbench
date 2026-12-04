import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeIdentity, setLogin } from "@/db/identity";
import {
  createNewsSource,
  JUYA_DAILY_FEED_URL,
  listNewsItems,
  listNewsSources,
  pruneNewsItems,
  togglePinNewsItem,
  upsertNewsItems,
} from "@/db/news";
import { saveSiteAiConfig } from "@/db/site-ai";
import { syncNewsFeeds } from "@/lib/news-sync";
import { assertSafeFeedUrl, parseFeedXml, parseJuyaDigestHtml } from "@/lib/rss";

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

describe("rss parser, Juya AI Daily digest parser, and SSRF safety", () => {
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
    expect(parsed[0].contentJson).toBe("");
  });

  it("parses Juya AI Daily structured HTML cleanly and filters unsafe URL schemes", () => {
    const encodedHtml = `&lt;h1&gt;AI 早报 2026-12-04&lt;/h1&gt;
    &lt;p&gt;&lt;strong&gt;视频版&lt;/strong&gt;：&lt;a href=&quot;https://www.bilibili.com/video/BV1test&quot;&gt;哔哩哔哩&lt;/a&gt; ｜ &lt;a href=&quot;javascript:alert(1)&quot;&gt;恶意链接&lt;/a&gt;&lt;/p&gt;
    &lt;h2&gt;概览&lt;/h2&gt;&lt;h3&gt;要闻&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;MiniMax 发布 M4&lt;/li&gt;&lt;/ul&gt;
    &lt;hr&gt;
    &lt;h2&gt;要闻&lt;/h2&gt;
    &lt;h3&gt;&lt;a href=&quot;https://example.com/m4&quot;&gt;MiniMax 发布旗舰模型 M4&lt;/a&gt; &lt;code&gt;#1&lt;/code&gt;&lt;/h3&gt;
    &lt;blockquote&gt;支持原生多模态与百万上下文，国内 API 输入 5 元。&lt;/blockquote&gt;
    &lt;p&gt;详细解读第一段。&lt;/p&gt;
    &lt;p&gt;相关链接：&lt;/p&gt;
    &lt;ul&gt;&lt;li&gt;&lt;a href=&quot;https://github.com/MiniMax-AI/MiniMax-M4&quot;&gt;GitHub&lt;/a&gt;&lt;/li&gt;&lt;/ul&gt;
    &lt;h2&gt;模型发布&lt;/h2&gt;
    &lt;h3&gt;&lt;a href=&quot;https://example.com/minicpm&quot;&gt;OpenBMB 开源 MiniCPM5&lt;/a&gt; &lt;code&gt;#2&lt;/code&gt;&lt;/h3&gt;
    &lt;blockquote&gt;端侧稀疏架构新模型开源。&lt;/blockquote&gt;`;

    const digest = parseJuyaDigestHtml(encodedHtml, "https://daily.juya.uk/issues/2026-12-04/");
    expect(digest).not.toBeNull();
    expect(digest?.issueTitle).toBe("AI 早报 2026-12-04");
    expect(digest?.videos).toEqual([{ label: "哔哩哔哩", url: "https://www.bilibili.com/video/BV1test" }]);
    expect(digest?.sections).toEqual(["要闻", "模型发布"]);
    expect(digest?.entries).toHaveLength(2);
    expect(digest?.entries[0]).toMatchObject({
      number: "#1",
      section: "要闻",
      title: "MiniMax 发布旗舰模型 M4",
      url: "https://example.com/m4",
      summary: "支持原生多模态与百万上下文，国内 API 输入 5 元。",
      paragraphs: ["详细解读第一段。"],
      links: ["https://github.com/MiniMax-AI/MiniMax-M4"],
    });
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

describe("news sync, Juya default source, AI summary, and retention pruning", () => {
  it("seeds ONLY Juya AI Daily by default, skips AI translation for structured digests, and summarizes plain feeds", async () => {
    const existing = listNewsSources();
    expect(existing).toHaveLength(1);
    expect(existing[0].url).toBe(JUYA_DAILY_FEED_URL);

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

    const juyaRss = `<rss xmlns:content="http://purl.org/rss/1.0/modules/content/" version="2.0"><channel>
      <item>
        <title>2026-12-04</title>
        <link>https://daily.juya.uk/issues/2026-12-04/</link>
        <guid>https://daily.juya.uk/issues/2026-12-04/</guid>
        <pubDate>Fri, 04 Dec 2026 01:46:13 GMT</pubDate>
        <description>今日早报摘要</description>
        <content:encoded>&lt;h1&gt;AI 早报 2026-12-04&lt;/h1&gt;&lt;h2&gt;概览&lt;/h2&gt;&lt;hr&gt;&lt;h2&gt;要闻&lt;/h2&gt;&lt;h3&gt;&lt;a href=&quot;https://example.com/a&quot;&gt;要闻一&lt;/a&gt; &lt;code&gt;#1&lt;/code&gt;&lt;/h3&gt;&lt;blockquote&gt;摘要一&lt;/blockquote&gt;&lt;h2&gt;模型发布&lt;/h2&gt;&lt;h3&gt;&lt;a href=&quot;https://example.com/b&quot;&gt;新模型二&lt;/a&gt; &lt;code&gt;#2&lt;/code&gt;&lt;/h3&gt;&lt;blockquote&gt;摘要二&lt;/blockquote&gt;</content:encoded>
      </item>
    </channel></rss>`;

    const customRss = `<rss version="2.0"><channel>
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
      nowMs: Date.parse("2026-12-04T02:00:00Z"),
      fetchXml: async (url) => (url === JUYA_DAILY_FEED_URL ? juyaRss : customRss),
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
                    summary: "开源权重编程模型发布，API 推理价格进一步下探。",
                    tags: ["大模型发布", "开源"],
                  })),
                }),
              },
            }],
          }),
        };
      },
    });

    // Juya digest + custom item inserted; ONLY custom item should consume Site AI summarization!
    expect(summary.insertedItems).toBe(2);
    expect(summary.summarizedItems).toBe(1);

    const juyaStored = listNewsItems({ category: "tech_news" });
    expect(juyaStored).toHaveLength(1);
    expect(juyaStored[0].aiStatus).toBe("skipped");
    expect(juyaStored[0].titleZh).toBe("AI 早报 2026-12-04");
    expect(juyaStored[0].digest?.entries).toHaveLength(2);

    const customStored = listNewsItems({ category: "model_release" });
    expect(customStored).toHaveLength(1);
    expect(customStored[0].titleZh).toBe("DeepSeek V4 正式发布");
    expect(customStored[0].aiStatus).toBe("done");

    // Verify 90-day pruning respects pinned items.
    upsertNewsItems(custom.id, "model_release", [
      { externalId: "old-unpinned", title: "Old Unpinned", url: "https://models.example.com/old1", publishedAt: "2026-06-01T00:00:00.000Z", rawExcerpt: "", contentJson: "" },
      { externalId: "old-pinned", title: "Old Pinned", url: "https://models.example.com/old2", publishedAt: "2026-06-01T00:00:00.000Z", rawExcerpt: "", contentJson: "" },
    ]);
    const oldPinned = listNewsItems({ category: "model_release" }).find((i) => i.externalId === "old-pinned")!;
    togglePinNewsItem(oldPinned.id, true);

    const pruned = pruneNewsItems(Date.parse("2026-12-04T02:00:00Z"), 90);
    expect(pruned).toBe(1);
    const remainingIds = listNewsItems({ category: "model_release" }).map((i) => i.externalId);
    expect(remainingIds).toContain("old-pinned");
    expect(remainingIds).not.toContain("old-unpinned");
  });
});
