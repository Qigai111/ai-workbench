import {
  ensureBaselineSubscriptionPrices,
  mergePriceAiOffers,
  readAiRadarPayload,
  recordRadarSyncResult,
  replaceLeaderboardCategory,
  upsertModelReleases,
} from "@/db/ai-radar";
import {
  LEADERBOARD_CATEGORIES,
  PRICEAI_HOME_URL,
  type LeaderboardCategory,
  type RadarSyncKey,
} from "@/lib/ai-radar";
import { AntiBotGateError, fetchPublicUrl, type PublicFetchResult } from "@/lib/ai-radar-fetch";
import {
  parseArenaLeaderboardJson,
  parseArtificialAnalysisHtml,
  parseOpenLmArenaHtml,
  parseOpenRouterModelsJson,
  parsePriceAiPayload,
  type ParsedLeaderboardRow,
} from "@/lib/ai-radar-parsers";

export type RadarFetcher = (
  url: string,
  options?: { accept?: string; timeoutMs?: number },
) => Promise<PublicFetchResult>;

export interface RadarSyncSummary {
  leaderboard?: { ok: boolean; count: number; error?: string };
  releases?: { ok: boolean; count: number; newlyAdded: number; error?: string };
  priceai?: { ok: boolean; count: number; error?: string };
}

const OPENLM_ARENA_URL = "https://openlm.ai/chatbot-arena/";
const AA_LIVE_LEADERBOARD_URL = "https://artificialanalysis.ai/leaderboards/models";
const AA_INDEX_CDN_BASE = "https://cdn.jsdelivr.net/gh/EvanZhouDev/ai-model-index@main/data";
const AA_CATEGORY_PATHS: Record<LeaderboardCategory, readonly string[]> = {
  text: ["llm/aa-intelligence.json"],
  code: ["llm/aa-coding.json", "llm/livecodebench.json"],
  vision: ["text-to-image/elo.json", "image-editing/elo.json"],
};
const ARENA_API_BASE = "https://api.wulong.dev/arena-ai-leaderboards/v1/leaderboard";
const ARENA_CDN_LATEST = "https://cdn.jsdelivr.net/gh/oolong-tea-2026/arena-ai-leaderboards@main/data/latest.json";
const ARENA_CDN_DATA = "https://cdn.jsdelivr.net/gh/oolong-tea-2026/arena-ai-leaderboards@main/data";
const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";

function extractLatestDate(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const candidates = [obj.date, obj.latest_date, obj.latestDate, obj.updated_at, obj.fetched_at];
  for (const val of candidates) {
    if (typeof val === "string") {
      const m = val.match(/\d{4}-\d{2}-\d{2}/);
      if (m) return m[0];
    }
  }
  return null;
}

async function fetchArenaCategory(
  category: LeaderboardCategory,
  fetcher: RadarFetcher,
  cachedDates: { cdn?: string | null },
) {
  const errors: string[] = [];

  // 1. Primary: Artificial Analysis Intelligence / Coding (LiveCodeBench fallback) / Image Elo via jsDelivr CDN
  for (const relPath of AA_CATEGORY_PATHS[category]) {
    try {
      const res = await fetcher(`${AA_INDEX_CDN_BASE}/${relPath}`, { accept: "application/json" });
      const label = relPath.includes("livecodebench") ? "LiveCodeBench" : "Artificial Analysis";
      const parsed = parseArenaLeaderboardJson(JSON.parse(res.body), category, label);
      if (parsed.length > 0) return parsed;
      errors.push(`${label} 返回空榜单`);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "Artificial Analysis 请求失败");
    }
  }

  // 2. Fallback: Arena AI REST mirror (wulong.dev)
  try {
    const res = await fetcher(`${ARENA_API_BASE}?name=${category}`, { accept: "application/json" });
    const parsed = parseArenaLeaderboardJson(JSON.parse(res.body), category, "LMArena (Arena AI)");
    if (parsed.length > 0) return parsed;
    errors.push("Arena API 返回空榜单");
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Arena API 请求失败");
  }

  // 3. Fallback: oolong-tea-2026 jsDelivr CDN
  try {
    if (cachedDates.cdn === undefined) {
      const latestRes = await fetcher(ARENA_CDN_LATEST, { accept: "application/json" });
      cachedDates.cdn = extractLatestDate(JSON.parse(latestRes.body));
    }
    if (cachedDates.cdn) {
      const res = await fetcher(`${ARENA_CDN_DATA}/${cachedDates.cdn}/${category}.json`, { accept: "application/json" });
      const parsed = parseArenaLeaderboardJson(JSON.parse(res.body), category, "LMArena (jsDelivr 镜像)");
      if (parsed.length > 0) return parsed;
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "jsDelivr 镜像请求失败");
  }

  throw new Error(errors[0] || "无法拉取榜单数据");
}

async function syncLeaderboards(fetcher: RadarFetcher): Promise<{ ok: boolean; count: number; error?: string }> {
  const cachedDates: { cdn?: string | null } = {};
  const filled = new Set<LeaderboardCategory>();
  let totalSaved = 0;
  let lastError = "";

  // 1. Primary live source: OpenLM Chatbot Arena unified table (covers Text / Coding / Vision with latest Elo rankings)
  for (let attempt = 0; attempt < 2 && filled.size === 0; attempt += 1) {
    try {
      const res = await fetcher(OPENLM_ARENA_URL, {
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        timeoutMs: 25_000,
      });
      const openLmBoards = parseOpenLmArenaHtml(res.body);
      for (const cat of LEADERBOARD_CATEGORIES) {
        if (openLmBoards[cat].length >= 5) {
          totalSaved += replaceLeaderboardCategory(cat, openLmBoards[cat]);
          filled.add(cat);
        }
      }
      break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : "OpenLM 榜单拉取失败";
    }
  }

  // 2. Secondary live source: Artificial Analysis official leaderboard SSR page (for text/code if OpenLM failed)
  if (!filled.has("text") || !filled.has("code")) {
    try {
      const res = await fetcher(AA_LIVE_LEADERBOARD_URL, {
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        timeoutMs: 25_000,
      });
      const aaBoards = parseArtificialAnalysisHtml(res.body);
      const candidates: Array<[LeaderboardCategory, ParsedLeaderboardRow[]]> = [
        ["text", aaBoards.text],
        ["code", aaBoards.code],
      ];
      for (const [cat, rows] of candidates) {
        if (!filled.has(cat) && rows.length >= 5) {
          totalSaved += replaceLeaderboardCategory(cat, rows);
          filled.add(cat);
        }
      }
    } catch (error) {
      if (!lastError) {
        lastError = error instanceof Error ? error.message : "Artificial Analysis 官方页拉取失败";
      }
    }
  }

  // 3. Tertiary fallback: jsDelivr mirrors & Arena REST API — only bootstrap empty/mirror categories, never overwrite fresh live data!
  const existingBoards = readAiRadarPayload().leaderboards;
  for (const cat of LEADERBOARD_CATEGORIES) {
    if (filled.has(cat)) continue;
    if (existingBoards[cat].length > 0 && /OpenLM|官方/.test(existingBoards[cat][0].sourceName)) {
      continue;
    }
    try {
      const rows = await fetchArenaCategory(cat, fetcher, cachedDates);
      totalSaved += replaceLeaderboardCategory(cat, rows);
      filled.add(cat);
    } catch (error) {
      lastError = error instanceof Error ? error.message : "榜单拉取失败";
    }
  }

  if (totalSaved > 0) {
    recordRadarSyncResult("leaderboard", { ok: true, itemCount: totalSaved });
    return { ok: true, count: totalSaved };
  }
  const msg = lastError || "未能获取榜单数据";
  recordRadarSyncResult("leaderboard", { ok: false, error: msg });
  return { ok: false, count: 0, error: msg };
}

async function syncReleases(fetcher: RadarFetcher): Promise<{ ok: boolean; count: number; newlyAdded: number; error?: string }> {
  try {
    const res = await fetcher(OPENROUTER_MODELS_URL, { accept: "application/json" });
    const parsed = parseOpenRouterModelsJson(JSON.parse(res.body));
    if (!parsed.length) {
      throw new Error("OpenRouter 模型列表解析为空");
    }
    const { total, newlyAdded } = upsertModelReleases(parsed);
    recordRadarSyncResult("releases", { ok: true, itemCount: total });
    return { ok: true, count: total, newlyAdded };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "拉取新模型目录失败";
    recordRadarSyncResult("releases", { ok: false, error: msg });
    return { ok: false, count: 0, newlyAdded: 0, error: msg };
  }
}

async function syncPriceAi(fetcher: RadarFetcher): Promise<{ ok: boolean; count: number; error?: string }> {
  ensureBaselineSubscriptionPrices();
  const customUrl = process.env.AIW_PRICEAI_JSON_URL?.trim();
  const candidates = [
    ...(customUrl ? [customUrl] : []),
    `${PRICEAI_HOME_URL}/channels`,
  ];

  let lastError = "";
  for (const url of candidates) {
    try {
      const res = await fetcher(url, { accept: "text/html,application/json;q=0.9,*/*;q=0.1" });
      const offers = parsePriceAiPayload(res.body, res.contentType, `${PRICEAI_HOME_URL}/channels`);
      if (offers.length > 0) {
        const count = mergePriceAiOffers(offers);
        recordRadarSyncResult("priceai", { ok: true, itemCount: count });
        return { ok: true, count };
      }
      lastError = "页面已连通，但未解析到结构化报价字段（已保留官方正价基准）";
    } catch (error) {
      if (error instanceof AntiBotGateError) {
        lastError = error.message;
        break;
      }
      lastError = error instanceof Error ? error.message : "PriceAI 请求失败";
    }
  }

  recordRadarSyncResult("priceai", { ok: false, error: lastError || "暂未拉取到 PriceAI 实时报价" });
  return { ok: false, count: 0, error: lastError || "暂未拉取到 PriceAI 实时报价" };
}

let inFlightSync: Promise<RadarSyncSummary> | null = null;

export async function syncAiRadar(
  scope: "all" | RadarSyncKey = "all",
  deps?: { fetcher?: RadarFetcher },
): Promise<RadarSyncSummary> {
  const fetcher = deps?.fetcher ?? fetchPublicUrl;

  const run = async (): Promise<RadarSyncSummary> => {
    const summary: RadarSyncSummary = {};
    if (scope === "all" || scope === "releases") {
      summary.releases = await syncReleases(fetcher);
    }
    if (scope === "all" || scope === "leaderboard") {
      summary.leaderboard = await syncLeaderboards(fetcher);
    }
    if (scope === "all" || scope === "priceai") {
      summary.priceai = await syncPriceAi(fetcher);
    }
    return summary;
  };

  if (deps?.fetcher) {
    return run();
  }
  if (inFlightSync) return inFlightSync;
  inFlightSync = run().finally(() => {
    inFlightSync = null;
  });
  return inFlightSync;
}
