import { getIdentityDb } from "@/db/identity";
import {
  LEADERBOARD_CATEGORIES,
  normalizeModelMatchKey,
  OFFICIAL_SUBSCRIPTION_BASELINE,
  type LeaderboardCategory,
  type LeaderboardEntry,
  type ModelReleaseEntry,
  type PricingCategory,
  type RadarSyncKey,
  type RadarSyncStatus,
  type SubscriptionPriceEntry,
} from "@/lib/ai-radar";

const SYNC_LABELS: Record<RadarSyncKey, string> = {
  leaderboard: "AI 能力榜单（Artificial Analysis / Arena）",
  releases: "新模型发布目录（OpenRouter）",
  priceai: "AI 订阅比价（PriceAI）",
};

export function ensureBaselineSubscriptionPrices(nowIso = new Date().toISOString()): void {
  const db = getIdentityDb();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO ai_subscription_prices (
      slug, service, plan_name, category, source_type,
      official_price_usd, official_price_cny, channel_low_cny, channel_note,
      billing_cycle, network_hint, payment_hint, stock_status,
      source_name, source_url, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const item of OFFICIAL_SUBSCRIPTION_BASELINE) {
      stmt.run(
        item.slug,
        item.service,
        item.planName,
        item.category,
        item.sourceType,
        item.officialPriceUsd,
        item.officialPriceCny,
        item.channelLowCny,
        item.channelNote,
        item.billingCycle,
        item.networkHint,
        item.paymentHint,
        item.stockStatus,
        item.sourceName,
        item.sourceUrl,
        nowIso,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors.
    }
    throw error;
  }
}

export function replaceLeaderboardCategory(
  category: LeaderboardCategory,
  entries: Array<{
    modelKey: string;
    modelName: string;
    vendor: string;
    license: string;
    rank: number;
    score: number | null;
    ci: number | null;
    votes: number | null;
    sourceName: string;
    fetchedAt: string;
  }>,
): number {
  if (!entries.length) return 0;
  const db = getIdentityDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const prevRows = db
      .prepare("SELECT model_key, rank FROM ai_leaderboard_entries WHERE category = ?")
      .all(category) as Array<{ model_key: string; rank: number }>;
    const prevRankMap = new Map<string, number>();
    for (const row of prevRows) {
      prevRankMap.set(row.model_key, Number(row.rank));
    }

    db.prepare("DELETE FROM ai_leaderboard_entries WHERE category = ?").run(category);
    const insert = db.prepare(`
      INSERT INTO ai_leaderboard_entries (
        category, model_key, model_name, vendor, license,
        rank, prev_rank, score, ci, votes, source_name, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const entry of entries) {
      const prevRank = prevRankMap.has(entry.modelKey) ? prevRankMap.get(entry.modelKey)! : null;
      insert.run(
        category,
        entry.modelKey,
        entry.modelName,
        entry.vendor,
        entry.license,
        entry.rank,
        prevRank,
        entry.score,
        entry.ci,
        entry.votes,
        entry.sourceName,
        entry.fetchedAt,
      );
    }
    db.exec("COMMIT");
    return entries.length;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors.
    }
    throw error;
  }
}

export function upsertModelReleases(
  items: Array<{
    modelId: string;
    name: string;
    vendor: string;
    releasedAt: string;
    contextLength: number | null;
    promptPricePerM: number | null;
    completionPricePerM: number | null;
    modalities: string;
    description: string;
    sourceUrl: string;
  }>,
  nowIso = new Date().toISOString(),
): { total: number; newlyAdded: number } {
  if (!items.length) return { total: 0, newlyAdded: 0 };
  const db = getIdentityDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const existingIds = new Set(
      (db.prepare("SELECT model_id FROM ai_model_releases").all() as Array<{ model_id: string }>).map(
        (r) => r.model_id,
      ),
    );
    const stmt = db.prepare(`
      INSERT INTO ai_model_releases (
        model_id, name, vendor, released_at, context_length,
        prompt_price_per_m, completion_price_per_m, modalities,
        description, source_url, first_seen_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(model_id) DO UPDATE SET
        name = excluded.name,
        vendor = excluded.vendor,
        released_at = excluded.released_at,
        context_length = excluded.context_length,
        prompt_price_per_m = excluded.prompt_price_per_m,
        completion_price_per_m = excluded.completion_price_per_m,
        modalities = excluded.modalities,
        description = excluded.description,
        source_url = excluded.source_url,
        updated_at = excluded.updated_at
    `);
    let newlyAdded = 0;
    for (const item of items) {
      if (!existingIds.has(item.modelId)) newlyAdded += 1;
      stmt.run(
        item.modelId,
        item.name,
        item.vendor,
        item.releasedAt,
        item.contextLength,
        item.promptPricePerM,
        item.completionPricePerM,
        item.modalities,
        item.description,
        item.sourceUrl,
        nowIso,
        nowIso,
      );
    }
    // Keep the most recent 240 models to keep SQLite lean.
    db.prepare(`
      DELETE FROM ai_model_releases
      WHERE model_id NOT IN (
        SELECT model_id FROM ai_model_releases ORDER BY released_at DESC, model_id ASC LIMIT 240
      )
    `).run();
    db.exec("COMMIT");
    return { total: items.length, newlyAdded };
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors.
    }
    throw error;
  }
}

export function mergePriceAiOffers(
  offers: Array<{
    slug: string;
    service: string;
    planName: string;
    category: PricingCategory;
    officialPriceUsd?: number | null;
    officialPriceCny?: number | null;
    channelLowCny: number | null;
    channelNote: string;
    billingCycle?: string;
    networkHint?: string;
    paymentHint?: string;
    stockStatus?: string;
    sourceName: string;
    sourceUrl: string;
  }>,
  nowIso = new Date().toISOString(),
): number {
  if (!offers.length) return 0;
  ensureBaselineSubscriptionPrices(nowIso);
  const db = getIdentityDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const existingBySlug = new Map<string, Record<string, unknown>>();
    for (const row of db.prepare("SELECT * FROM ai_subscription_prices").all() as Record<string, unknown>[]) {
      existingBySlug.set(String(row.slug), row);
    }
    const upsert = db.prepare(`
      INSERT INTO ai_subscription_prices (
        slug, service, plan_name, category, source_type,
        official_price_usd, official_price_cny, channel_low_cny, channel_note,
        billing_cycle, network_hint, payment_hint, stock_status,
        source_name, source_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        service = excluded.service,
        plan_name = excluded.plan_name,
        source_type = excluded.source_type,
        official_price_usd = COALESCE(excluded.official_price_usd, ai_subscription_prices.official_price_usd),
        official_price_cny = COALESCE(excluded.official_price_cny, ai_subscription_prices.official_price_cny),
        channel_low_cny = excluded.channel_low_cny,
        channel_note = CASE WHEN excluded.channel_note <> '' THEN excluded.channel_note ELSE ai_subscription_prices.channel_note END,
        stock_status = CASE WHEN excluded.stock_status <> '' THEN excluded.stock_status ELSE ai_subscription_prices.stock_status END,
        source_name = excluded.source_name,
        source_url = CASE WHEN excluded.source_url <> '' THEN excluded.source_url ELSE ai_subscription_prices.source_url END,
        updated_at = excluded.updated_at
    `);
    let count = 0;
    for (const offer of offers) {
      const prev = existingBySlug.get(offer.slug);
      upsert.run(
        offer.slug,
        offer.service,
        offer.planName,
        offer.category,
        "priceai_live",
        offer.officialPriceUsd ?? (prev?.official_price_usd != null ? Number(prev.official_price_usd) : null),
        offer.officialPriceCny ?? (prev?.official_price_cny != null ? Number(prev.official_price_cny) : null),
        offer.channelLowCny,
        offer.channelNote,
        offer.billingCycle ?? String(prev?.billing_cycle ?? "月付"),
        offer.networkHint ?? String(prev?.network_hint ?? ""),
        offer.paymentHint ?? String(prev?.payment_hint ?? ""),
        offer.stockStatus ?? "",
        offer.sourceName,
        offer.sourceUrl,
        nowIso,
      );
      count += 1;
    }
    db.exec("COMMIT");
    return count;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors.
    }
    throw error;
  }
}

export function recordRadarSyncResult(
  sourceKey: RadarSyncKey,
  result: { ok: boolean; itemCount?: number; error?: string },
  nowIso = new Date().toISOString(),
): void {
  const db = getIdentityDb();
  const label = SYNC_LABELS[sourceKey];
  if (result.ok) {
    db.prepare(`
      INSERT INTO ai_radar_sync_state (source_key, source_label, last_attempt_at, last_ok_at, last_error, item_count)
      VALUES (?, ?, ?, ?, '', ?)
      ON CONFLICT(source_key) DO UPDATE SET
        source_label = excluded.source_label,
        last_attempt_at = excluded.last_attempt_at,
        last_ok_at = excluded.last_ok_at,
        last_error = '',
        item_count = excluded.item_count
    `).run(sourceKey, label, nowIso, nowIso, Math.max(0, result.itemCount ?? 0));
  } else {
    db.prepare(`
      INSERT INTO ai_radar_sync_state (source_key, source_label, last_attempt_at, last_ok_at, last_error, item_count)
      VALUES (?, ?, ?, NULL, ?, 0)
      ON CONFLICT(source_key) DO UPDATE SET
        source_label = excluded.source_label,
        last_attempt_at = excluded.last_attempt_at,
        last_error = excluded.last_error
    `).run(sourceKey, label, nowIso, (result.error ?? "同步失败").slice(0, 300));
  }
}

export function readRadarSyncStatuses(): RadarSyncStatus[] {
  const rows = getIdentityDb()
    .prepare("SELECT source_key, source_label, last_attempt_at, last_ok_at, last_error, item_count FROM ai_radar_sync_state")
    .all() as Record<string, unknown>[];
  const byKey = new Map<string, Record<string, unknown>>();
  for (const row of rows) byKey.set(String(row.source_key), row);

  const keys: RadarSyncKey[] = ["leaderboard", "releases", "priceai"];
  return keys.map((key) => {
    const row = byKey.get(key);
    return {
      sourceKey: key,
      sourceLabel: SYNC_LABELS[key],
      lastAttemptAt: row?.last_attempt_at ? String(row.last_attempt_at) : null,
      lastOkAt: row?.last_ok_at ? String(row.last_ok_at) : null,
      lastError: row?.last_error ? String(row.last_error) : "",
      itemCount: Number(row?.item_count ?? 0),
    };
  });
}

export function readAiRadarPayload(nowIso = new Date().toISOString()): {
  leaderboards: Record<LeaderboardCategory, LeaderboardEntry[]>;
  releases: ModelReleaseEntry[];
  prices: SubscriptionPriceEntry[];
  syncStatuses: RadarSyncStatus[];
} {
  ensureBaselineSubscriptionPrices(nowIso);
  const db = getIdentityDb();

  const releaseRows = db
    .prepare(`
      SELECT model_id, name, vendor, released_at, context_length,
             prompt_price_per_m, completion_price_per_m, modalities,
             description, source_url, first_seen_at, updated_at
      FROM ai_model_releases
      ORDER BY released_at DESC, name ASC
      LIMIT 120
    `)
    .all() as Record<string, unknown>[];

  const releases: ModelReleaseEntry[] = releaseRows.map((row) => ({
    modelId: String(row.model_id),
    name: String(row.name),
    vendor: String(row.vendor ?? ""),
    releasedAt: String(row.released_at ?? ""),
    contextLength: row.context_length == null ? null : Number(row.context_length),
    promptPricePerM: row.prompt_price_per_m == null ? null : Number(row.prompt_price_per_m),
    completionPricePerM: row.completion_price_per_m == null ? null : Number(row.completion_price_per_m),
    modalities: String(row.modalities ?? ""),
    description: String(row.description ?? ""),
    sourceUrl: String(row.source_url ?? ""),
    firstSeenAt: String(row.first_seen_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  }));

  // Build quick lookup from normalized model key -> OpenRouter API price & context window.
  const pricingLookup = new Map<string, ModelReleaseEntry>();
  for (const rel of releases) {
    const k1 = normalizeModelMatchKey(rel.modelId);
    const k2 = normalizeModelMatchKey(rel.name);
    if (k1 && !pricingLookup.has(k1)) pricingLookup.set(k1, rel);
    if (k2 && !pricingLookup.has(k2)) pricingLookup.set(k2, rel);
  }

  const lbRows = db
    .prepare(`
      SELECT category, model_key, model_name, vendor, license,
             rank, prev_rank, score, ci, votes, source_name, fetched_at
      FROM ai_leaderboard_entries
      ORDER BY category ASC, rank ASC, model_name ASC
    `)
    .all() as Record<string, unknown>[];

  const leaderboards: Record<LeaderboardCategory, LeaderboardEntry[]> = {
    text: [],
    code: [],
    vision: [],
  };

  for (const row of lbRows) {
    const cat = String(row.category) as LeaderboardCategory;
    if (!LEADERBOARD_CATEGORIES.includes(cat)) continue;
    const modelName = String(row.model_name);
    const matchKey = normalizeModelMatchKey(modelName);
    const matchedRelease = pricingLookup.get(matchKey);
    leaderboards[cat].push({
      category: cat,
      modelKey: String(row.model_key),
      modelName,
      vendor: String(row.vendor ?? ""),
      license: String(row.license ?? ""),
      rank: Number(row.rank),
      prevRank: row.prev_rank == null ? null : Number(row.prev_rank),
      score: row.score == null ? null : Number(row.score),
      ci: row.ci == null ? null : Number(row.ci),
      votes: row.votes == null ? null : Number(row.votes),
      sourceName: String(row.source_name ?? ""),
      fetchedAt: String(row.fetched_at ?? ""),
      promptPricePerM: matchedRelease?.promptPricePerM ?? null,
      completionPricePerM: matchedRelease?.completionPricePerM ?? null,
      contextLength: matchedRelease?.contextLength ?? null,
    });
  }

  const priceRows = db
    .prepare(`
      SELECT slug, service, plan_name, category, source_type,
             official_price_usd, official_price_cny, channel_low_cny, channel_note,
             billing_cycle, network_hint, payment_hint, stock_status,
             source_name, source_url, updated_at
      FROM ai_subscription_prices
      ORDER BY CASE source_type WHEN 'priceai_live' THEN 0 ELSE 1 END ASC,
               CASE category WHEN 'chat' THEN 0 WHEN 'coding' THEN 1 WHEN 'multimodal' THEN 2 ELSE 3 END ASC,
               service ASC,
               COALESCE(official_price_cny, channel_low_cny, 9999) ASC
    `)
    .all() as Record<string, unknown>[];

  const prices: SubscriptionPriceEntry[] = priceRows.map((row) => ({
    slug: String(row.slug),
    service: String(row.service),
    planName: String(row.plan_name),
    category: String(row.category) as PricingCategory,
    sourceType: String(row.source_type) as SubscriptionPriceEntry["sourceType"],
    officialPriceUsd: row.official_price_usd == null ? null : Number(row.official_price_usd),
    officialPriceCny: row.official_price_cny == null ? null : Number(row.official_price_cny),
    channelLowCny: row.channel_low_cny == null ? null : Number(row.channel_low_cny),
    channelNote: String(row.channel_note ?? ""),
    billingCycle: String(row.billing_cycle ?? "月付"),
    networkHint: String(row.network_hint ?? ""),
    paymentHint: String(row.payment_hint ?? ""),
    stockStatus: String(row.stock_status ?? ""),
    sourceName: String(row.source_name ?? ""),
    sourceUrl: String(row.source_url ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  }));

  return {
    leaderboards,
    releases,
    prices,
    syncStatuses: readRadarSyncStatuses(),
  };
}
