import { getIdentityDb } from "@/db/identity";
import type { ParsedFeedItem } from "@/lib/rss";
import { nowIso } from "@/lib/time";

export type NewsCategory = "model_release" | "tech_news";

export interface NewsSource {
  id: number;
  name: string;
  category: NewsCategory;
  url: string;
  enabled: boolean;
  isBuiltin: boolean;
  lastFetchedAt: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  createdAt: string;
}

export interface NewsItem {
  id: number;
  sourceId: number;
  sourceName: string;
  category: NewsCategory;
  externalId: string;
  title: string;
  titleZh: string;
  url: string;
  publishedAt: string;
  fetchedAt: string;
  rawExcerpt: string;
  aiSummary: string;
  aiTags: string;
  aiStatus: "pending" | "done" | "skipped" | "error";
  pinned: boolean;
}

export const BUILTIN_NEWS_SOURCES: ReadonlyArray<{ name: string; category: NewsCategory; url: string }> = [
  { name: "OpenAI News", category: "model_release", url: "https://openai.com/news/rss.xml" },
  { name: "Google AI Blog", category: "model_release", url: "https://blog.google/technology/ai/rss/" },
  { name: "Hugging Face Blog", category: "model_release", url: "https://huggingface.co/blog/feed.xml" },
  { name: "Claude Code Releases", category: "model_release", url: "https://github.com/anthropics/claude-code/releases.atom" },
  { name: "OpenAI Codex Releases", category: "model_release", url: "https://github.com/openai/codex/releases.atom" },
  { name: "Ollama Releases", category: "model_release", url: "https://github.com/ollama/ollama/releases.atom" },
  { name: "Simon Willison's Weblog", category: "tech_news", url: "https://simonwillison.net/atom/everything/" },
  { name: "Hacker News AI 精选", category: "tech_news", url: "https://hnrss.org/newest?q=LLM+OR+Claude+OR+OpenAI+OR+DeepSeek+OR+Gemini&points=80" },
  { name: "机器之心", category: "tech_news", url: "https://www.jiqizhixin.com/rss" },
];

export function ensureDefaultNewsSources(): void {
  const db = getIdentityDb();
  const seeded = db.prepare("SELECT 1 FROM identity_meta WHERE key = 'news_sources_seeded_v1'").get();
  if (seeded) return;

  const now = nowIso();
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!db.prepare("SELECT 1 FROM identity_meta WHERE key = 'news_sources_seeded_v1'").get()) {
      const insert = db.prepare(`
        INSERT OR IGNORE INTO news_sources (name, category, url, enabled, is_builtin, created_at)
        VALUES (?, ?, ?, 1, 1, ?)
      `);
      for (const src of BUILTIN_NEWS_SOURCES) {
        insert.run(src.name, src.category, src.url, now);
      }
      db.prepare("INSERT OR REPLACE INTO identity_meta(key, value) VALUES ('news_sources_seeded_v1', '1')").run();
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function mapSource(row: Record<string, unknown>): NewsSource {
  return {
    id: Number(row.id),
    name: String(row.name),
    category: row.category as NewsCategory,
    url: String(row.url),
    enabled: Boolean(Number(row.enabled)),
    isBuiltin: Boolean(Number(row.is_builtin)),
    lastFetchedAt: row.last_fetched_at == null ? null : String(row.last_fetched_at),
    lastOkAt: row.last_ok_at == null ? null : String(row.last_ok_at),
    lastError: row.last_error == null ? null : String(row.last_error),
    consecutiveFailures: Number(row.consecutive_failures ?? 0),
    createdAt: String(row.created_at),
  };
}

function mapItem(row: Record<string, unknown>): NewsItem {
  return {
    id: Number(row.id),
    sourceId: Number(row.source_id),
    sourceName: String(row.source_name ?? ""),
    category: row.category as NewsCategory,
    externalId: String(row.external_id),
    title: String(row.title),
    titleZh: String(row.title_zh ?? ""),
    url: String(row.url),
    publishedAt: String(row.published_at),
    fetchedAt: String(row.fetched_at),
    rawExcerpt: String(row.raw_excerpt ?? ""),
    aiSummary: String(row.ai_summary ?? ""),
    aiTags: String(row.ai_tags ?? ""),
    aiStatus: row.ai_status as NewsItem["aiStatus"],
    pinned: Boolean(Number(row.pinned)),
  };
}

export function listNewsSources(): NewsSource[] {
  ensureDefaultNewsSources();
  const rows = getIdentityDb()
    .prepare("SELECT * FROM news_sources ORDER BY category ASC, id ASC")
    .all() as Record<string, unknown>[];
  return rows.map(mapSource);
}

export function createNewsSource(input: { name: string; category: NewsCategory; url: string }): NewsSource {
  ensureDefaultNewsSources();
  const name = input.name.trim();
  const rawUrl = input.url.trim();
  if (!name || name.length > 80) throw new Error("订阅源名称须为 1–80 个字符");
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("订阅源 URL 格式无效");
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error("请填写不含凭据的 HTTP(S) 订阅源链接");
  }
  const now = nowIso();
  try {
    const info = getIdentityDb()
      .prepare("INSERT INTO news_sources (name, category, url, enabled, is_builtin, created_at) VALUES (?, ?, ?, 1, 0, ?)")
      .run(name, input.category, parsed.href, now);
    const row = getIdentityDb().prepare("SELECT * FROM news_sources WHERE id = ?").get(Number(info.lastInsertRowid)) as Record<string, unknown>;
    return mapSource(row);
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed: news_sources.url")) {
      throw new Error("该订阅源链接已存在");
    }
    throw error;
  }
}

export function toggleNewsSource(id: number, enabled: boolean): boolean {
  ensureDefaultNewsSources();
  const res = getIdentityDb()
    .prepare("UPDATE news_sources SET enabled = ?, consecutive_failures = CASE WHEN ? = 1 THEN 0 ELSE consecutive_failures END WHERE id = ?")
    .run(enabled ? 1 : 0, enabled ? 1 : 0, id);
  return Boolean(res.changes);
}

export function deleteNewsSource(id: number): boolean {
  ensureDefaultNewsSources();
  return Boolean(getIdentityDb().prepare("DELETE FROM news_sources WHERE id = ?").run(id).changes);
}

export function recordSourceFetchResult(id: number, ok: boolean, errorMessage?: string, fetchedAt = nowIso()): void {
  if (ok) {
    getIdentityDb()
      .prepare("UPDATE news_sources SET last_fetched_at = ?, last_ok_at = ?, last_error = NULL, consecutive_failures = 0 WHERE id = ?")
      .run(fetchedAt, fetchedAt, id);
  } else {
    getIdentityDb()
      .prepare("UPDATE news_sources SET last_fetched_at = ?, last_error = ?, consecutive_failures = consecutive_failures + 1 WHERE id = ?")
      .run(fetchedAt, (errorMessage || "抓取失败").slice(0, 240), id);
  }
}

export function upsertNewsItems(sourceId: number, category: NewsCategory, items: ParsedFeedItem[], fetchedAt = nowIso()): number {
  if (!items.length) return 0;
  const db = getIdentityDb();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO news_items (
      source_id, category, external_id, title, title_zh, url, published_at, fetched_at, raw_excerpt, ai_status
    ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, 'pending')
  `);
  let inserted = 0;
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const item of items) {
      const res = stmt.run(sourceId, category, item.externalId, item.title, item.url, item.publishedAt, fetchedAt, item.rawExcerpt);
      if (res.changes) inserted += 1;
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return inserted;
}

export function listNewsItems(options: { category?: NewsCategory | "all"; query?: string; limit?: number } = {}): NewsItem[] {
  ensureDefaultNewsSources();
  const category = options.category ?? "all";
  const limit = Math.max(1, Math.min(120, options.limit ?? 50));
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (category !== "all") {
    where.push("n.category = ?");
    params.push(category);
  }
  const q = options.query?.trim();
  if (q) {
    where.push("(n.title LIKE ? OR n.title_zh LIKE ? OR n.ai_summary LIKE ? OR n.ai_tags LIKE ? OR n.raw_excerpt LIKE ? OR s.name LIKE ?)");
    const pattern = `%${q}%`;
    params.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const sql = `
    SELECT n.*, s.name AS source_name
    FROM news_items n
    JOIN news_sources s ON s.id = n.source_id
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY n.pinned DESC, n.published_at DESC, n.id DESC
    LIMIT ?
  `;
  const rows = getIdentityDb().prepare(sql).all(...params, limit) as Record<string, unknown>[];
  return rows.map(mapItem);
}

export function listPendingNewsItemsForAi(limit = 6): NewsItem[] {
  const rows = getIdentityDb()
    .prepare(`
      SELECT n.*, s.name AS source_name
      FROM news_items n
      JOIN news_sources s ON s.id = n.source_id
      WHERE n.ai_status = 'pending'
      ORDER BY n.published_at DESC, n.id DESC
      LIMIT ?
    `)
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapItem);
}

export function saveNewsItemAiSummary(id: number, summary: { titleZh: string; aiSummary: string; aiTags: string }): void {
  getIdentityDb()
    .prepare("UPDATE news_items SET title_zh = ?, ai_summary = ?, ai_tags = ?, ai_status = 'done' WHERE id = ?")
    .run(summary.titleZh.slice(0, 220), summary.aiSummary.slice(0, 800), summary.aiTags.slice(0, 160), id);
}

export function markNewsItemAiError(id: number): void {
  getIdentityDb().prepare("UPDATE news_items SET ai_status = 'error' WHERE id = ?").run(id);
}

export function togglePinNewsItem(id: number, pinned: boolean): boolean {
  return Boolean(getIdentityDb().prepare("UPDATE news_items SET pinned = ? WHERE id = ?").run(pinned ? 1 : 0, id).changes);
}

export function deleteNewsItem(id: number): boolean {
  return Boolean(getIdentityDb().prepare("DELETE FROM news_items WHERE id = ?").run(id).changes);
}

export function pruneNewsItems(nowMs = Date.now(), retentionDays = 90): number {
  const cutoffIso = new Date(nowMs - retentionDays * 86_400_000).toISOString();
  const res = getIdentityDb()
    .prepare("DELETE FROM news_items WHERE pinned = 0 AND published_at < ?")
    .run(cutoffIso);
  return Number(res.changes ?? 0);
}
