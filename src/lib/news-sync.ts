import { z } from "zod";
import {
  listNewsSources,
  listPendingNewsItemsForAi,
  markNewsItemAiError,
  recordSourceFetchResult,
  saveNewsItemAiSummary,
  upsertNewsItems,
  type NewsSource,
} from "@/db/news";
import { resolveSiteAiConfig } from "@/db/site-ai";
import { fetchFeedXml, parseFeedXml } from "@/lib/rss";
import { callSiteAiJson, type AiFetchLike } from "@/lib/site-ai";

const batchSummarySchema = z.object({
  items: z.array(
    z.object({
      id: z.coerce.number().int().positive(),
      titleZh: z.string().trim().min(1).max(200),
      summary: z.string().trim().min(4).max(600),
      tags: z.array(z.string().trim().min(1).max(24)).max(4).default([]),
    }),
  ),
});

export interface NewsSyncSummary {
  sourcesChecked: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  insertedItems: number;
  summarizedItems: number;
}

function shouldSkipDueToBackoff(source: NewsSource, nowMs: number): boolean {
  if (source.consecutiveFailures < 3 || !source.lastFetchedAt) return false;
  const lastMs = Date.parse(source.lastFetchedAt);
  if (!Number.isFinite(lastMs)) return false;
  const backoffHours = Math.min(12, 2 ** (source.consecutiveFailures - 2));
  return nowMs - lastMs < backoffHours * 3_600_000;
}

export async function summarizePendingNewsItems(
  maxItems = 6,
  fetchAi?: AiFetchLike,
): Promise<number> {
  const aiCfg = resolveSiteAiConfig();
  if (!aiCfg.enabled || !aiCfg.configured) return 0;

  const pending = listPendingNewsItemsForAi(maxItems);
  if (!pending.length) return 0;

  const systemPrompt = [
    "你是 AI 行业资讯编辑。请将输入的每条英文或中文 AI 资讯整理为简洁、客观的中文精读摘要。",
    "严格只输出 JSON 对象：{\"items\":[{\"id\":123,\"titleZh\":\"简洁中文标题（若原标题已是清晰中文则保留）\",\"summary\":\"2句中文精读：说清发布了什么/核心变化，以及对开发者或普通用户的实际意义\",\"tags\":[\"标签1\",\"标签2\"]}]}",
    "要求：不夸大不编造未提及参数；每条 tags 最多 3 个短标签（如 模型发布、开源、降价、Agent、编程、安全）。",
  ].join("\n");

  const payload = pending.map((item) => ({
    id: item.id,
    source: item.sourceName,
    category: item.category === "model_release" ? "大模型与工具发布" : "AI科技新闻",
    title: item.title,
    excerpt: item.rawExcerpt.slice(0, 420),
  }));

  try {
    const result = await callSiteAiJson({
      userId: 0,
      feature: "news_summary",
      systemPrompt,
      userPrompt: JSON.stringify(payload),
      schema: batchSummarySchema,
      maxTokens: 1600,
      temperature: 0.2,
      fetchImpl: fetchAi,
    });

    const validIds = new Set(pending.map((item) => item.id));
    let updated = 0;
    for (const row of result.data.items) {
      if (!validIds.has(row.id)) continue;
      saveNewsItemAiSummary(row.id, {
        titleZh: row.titleZh,
        aiSummary: row.summary,
        aiTags: row.tags.join("，"),
      });
      updated += 1;
    }
    return updated;
  } catch (error) {
    // Only mark items as error if it's a parse/format failure; keep pending if quota/upstream temporary outage.
    const code = (error as { code?: string })?.code;
    if (code === "parse") {
      for (const item of pending) markNewsItemAiError(item.id);
    }
    return 0;
  }
}

export async function syncNewsFeeds(options: {
  force?: boolean;
  nowMs?: number;
  fetchXml?: (url: string) => Promise<string>;
  fetchAi?: AiFetchLike;
} = {}): Promise<NewsSyncSummary> {
  const nowMs = options.nowMs ?? Date.now();
  const fetchXml = options.fetchXml ?? fetchFeedXml;
  const sources = listNewsSources().filter((src) => src.enabled);

  let sourcesChecked = 0;
  let sourcesSucceeded = 0;
  let sourcesFailed = 0;
  let insertedItems = 0;

  const queue = sources.filter((src) => options.force || !shouldSkipDueToBackoff(src, nowMs));
  const concurrency = 3;

  async function worker() {
    while (queue.length > 0) {
      const source = queue.shift();
      if (!source) break;
      sourcesChecked += 1;
      try {
        const xml = await fetchXml(source.url);
        const parsed = parseFeedXml(xml, source.url, nowMs).slice(0, 15);
        insertedItems += upsertNewsItems(source.id, source.category, parsed, new Date(nowMs).toISOString());
        recordSourceFetchResult(source.id, true, undefined, new Date(nowMs).toISOString());
        sourcesSucceeded += 1;
      } catch (error) {
        const msg = error instanceof Error ? error.message : "抓取失败";
        recordSourceFetchResult(source.id, false, msg, new Date(nowMs).toISOString());
        sourcesFailed += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));

  const summarizedItems = await summarizePendingNewsItems(6, options.fetchAi);

  return {
    sourcesChecked,
    sourcesSucceeded,
    sourcesFailed,
    insertedItems,
    summarizedItems,
  };
}
