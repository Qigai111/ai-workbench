import { getIdentityDb } from "@/db/identity";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackCounts,
  type FeedbackRecord,
  type FeedbackStatus,
} from "@/lib/feedback";

export const MAX_FEEDBACK_PER_HOUR = 10;
export const MIN_FEEDBACK_LENGTH = 3;
export const MAX_FEEDBACK_LENGTH = 2000;
export const MAX_ADMIN_NOTE_LENGTH = 1000;

export class FeedbackRateLimitError extends Error {
  constructor(message = "提交过于频繁，请稍后再试") {
    super(message);
    this.name = "FeedbackRateLimitError";
  }
}

export function sanitizePagePath(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) return "";
  const withoutQuery = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (!withoutQuery || /[\p{Cc}\p{Bidi_Control}]/u.test(withoutQuery)) return "";
  return withoutQuery.slice(0, 200);
}

function sanitizeMultiline(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

function mapFeedbackRow(row: Record<string, unknown>): FeedbackRecord {
  const category = FEEDBACK_CATEGORIES.includes(row.category as FeedbackCategory)
    ? (row.category as FeedbackCategory)
    : "other";
  const status = FEEDBACK_STATUSES.includes(row.status as FeedbackStatus)
    ? (row.status as FeedbackStatus)
    : "open";
  const liveUsername = typeof row.live_username === "string" && row.live_username ? row.live_username : "";
  const liveAlias = typeof row.live_team_alias === "string" ? row.live_team_alias : null;
  return {
    id: Number(row.id),
    userId: row.user_id == null ? null : Number(row.user_id),
    username: liveUsername || String(row.username_snapshot ?? ""),
    teamAlias: liveAlias !== null ? liveAlias : String(row.team_alias_snapshot ?? ""),
    category,
    pagePath: String(row.page_path ?? ""),
    content: String(row.content ?? ""),
    status,
    adminNote: String(row.admin_note ?? ""),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
    resolvedAt: row.resolved_at == null ? null : String(row.resolved_at),
  };
}

export function createUserFeedback(
  input: {
    userId: number;
    username: string;
    teamAlias?: string;
    category: FeedbackCategory;
    pagePath?: string;
    content: string;
  },
  nowMs = Date.now(),
): FeedbackRecord {
  const content = sanitizeMultiline(input.content);
  if (content.length < MIN_FEEDBACK_LENGTH) {
    throw new Error(`反馈内容至少需要 ${MIN_FEEDBACK_LENGTH} 个字符`);
  }
  if (content.length > MAX_FEEDBACK_LENGTH) {
    throw new Error(`反馈内容不能超过 ${MAX_FEEDBACK_LENGTH} 个字符`);
  }
  if (!FEEDBACK_CATEGORIES.includes(input.category)) {
    throw new Error("反馈分类无效");
  }

  const pagePath = sanitizePagePath(input.pagePath);
  const nowIso = new Date(nowMs).toISOString();
  const windowStartIso = new Date(nowMs - 3_600_000).toISOString();
  const db = getIdentityDb();

  db.exec("BEGIN IMMEDIATE");
  try {
    const recent = db
      .prepare("SELECT COUNT(*) AS cnt FROM user_feedback WHERE user_id = ? AND created_at > ?")
      .get(input.userId, windowStartIso) as { cnt?: number } | undefined;
    if (Number(recent?.cnt ?? 0) >= MAX_FEEDBACK_PER_HOUR) {
      db.exec("ROLLBACK");
      throw new FeedbackRateLimitError(`每小时最多提交 ${MAX_FEEDBACK_PER_HOUR} 条反馈，请稍后再试`);
    }

    const res = db
      .prepare(`
        INSERT INTO user_feedback (
          user_id, username_snapshot, team_alias_snapshot,
          category, page_path, content, status, admin_note,
          created_at, updated_at, resolved_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 'open', '', ?, ?, NULL)
      `)
      .run(
        input.userId,
        input.username,
        (input.teamAlias ?? "").trim(),
        input.category,
        pagePath,
        content,
        nowIso,
        nowIso,
      );

    const row = db
      .prepare(`
        SELECT f.*, u.username AS live_username, u.team_alias AS live_team_alias
        FROM user_feedback f
        LEFT JOIN users u ON u.id = f.user_id
        WHERE f.id = ?
      `)
      .get(Number(res.lastInsertRowid)) as Record<string, unknown>;

    db.exec("COMMIT");
    return mapFeedbackRow(row);
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Already rolled back.
    }
    throw error;
  }
}

export function listUserOwnFeedback(userId: number, limit = 20): FeedbackRecord[] {
  const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
  const rows = getIdentityDb()
    .prepare(`
      SELECT f.*, u.username AS live_username, u.team_alias AS live_team_alias
      FROM user_feedback f
      LEFT JOIN users u ON u.id = f.user_id
      WHERE f.user_id = ?
      ORDER BY f.id DESC
      LIMIT ?
    `)
    .all(userId, safeLimit) as Record<string, unknown>[];
  return rows.map(mapFeedbackRow);
}

export function readFeedbackCounts(): FeedbackCounts {
  const rows = getIdentityDb()
    .prepare("SELECT status, COUNT(*) AS cnt FROM user_feedback GROUP BY status")
    .all() as Array<{ status: string; cnt: number }>;
  const counts: FeedbackCounts = { all: 0, open: 0, in_progress: 0, resolved: 0, dismissed: 0 };
  for (const row of rows) {
    const n = Number(row.cnt ?? 0);
    counts.all += n;
    if (row.status === "open") counts.open = n;
    else if (row.status === "in_progress") counts.in_progress = n;
    else if (row.status === "resolved") counts.resolved = n;
    else if (row.status === "dismissed") counts.dismissed = n;
  }
  return counts;
}

export function listAllFeedback(options?: {
  status?: FeedbackStatus | "all";
  category?: FeedbackCategory | "all";
  limit?: number;
}): { items: FeedbackRecord[]; counts: FeedbackCounts } {
  const db = getIdentityDb();
  const safeLimit = Math.max(1, Math.min(200, Math.round(options?.limit ?? 100)));
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (options?.status && options.status !== "all" && FEEDBACK_STATUSES.includes(options.status)) {
    clauses.push("f.status = ?");
    params.push(options.status);
  }
  if (options?.category && options.category !== "all" && FEEDBACK_CATEGORIES.includes(options.category)) {
    clauses.push("f.category = ?");
    params.push(options.category);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = db
    .prepare(`
      SELECT f.*, u.username AS live_username, u.team_alias AS live_team_alias
      FROM user_feedback f
      LEFT JOIN users u ON u.id = f.user_id
      ${where}
      ORDER BY CASE f.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END ASC,
               f.id DESC
      LIMIT ?
    `)
    .all(...params, safeLimit) as Record<string, unknown>[];

  return {
    items: rows.map(mapFeedbackRow),
    counts: readFeedbackCounts(),
  };
}

export function updateFeedbackByAdmin(
  id: number,
  patch: { status?: FeedbackStatus; adminNote?: string },
  nowMs = Date.now(),
): FeedbackRecord | null {
  const db = getIdentityDb();
  const existing = db
    .prepare("SELECT id, status, admin_note, resolved_at FROM user_feedback WHERE id = ?")
    .get(id) as { id: number; status: FeedbackStatus; admin_note: string; resolved_at: string | null } | undefined;
  if (!existing) return null;

  const nextStatus = patch.status ?? existing.status;
  if (!FEEDBACK_STATUSES.includes(nextStatus)) {
    throw new Error("反馈状态无效");
  }
  const nextNote = patch.adminNote !== undefined
    ? sanitizeMultiline(patch.adminNote)
    : existing.admin_note;
  if (nextNote.length > MAX_ADMIN_NOTE_LENGTH) {
    throw new Error(`回复备注不能超过 ${MAX_ADMIN_NOTE_LENGTH} 个字符`);
  }

  const nowIso = new Date(nowMs).toISOString();
  let nextResolvedAt = existing.resolved_at;
  if (nextStatus === "resolved") {
    nextResolvedAt = existing.resolved_at ?? nowIso;
  } else if (nextStatus === "open" || nextStatus === "in_progress") {
    nextResolvedAt = null;
  }

  db.prepare(`
    UPDATE user_feedback
    SET status = ?, admin_note = ?, updated_at = ?, resolved_at = ?
    WHERE id = ?
  `).run(nextStatus, nextNote, nowIso, nextResolvedAt, id);

  const row = db
    .prepare(`
      SELECT f.*, u.username AS live_username, u.team_alias AS live_team_alias
      FROM user_feedback f
      LEFT JOIN users u ON u.id = f.user_id
      WHERE f.id = ?
    `)
    .get(id) as Record<string, unknown>;
  return mapFeedbackRow(row);
}

export function deleteFeedbackByAdmin(id: number): boolean {
  const res = getIdentityDb().prepare("DELETE FROM user_feedback WHERE id = ?").run(id);
  return Boolean(res.changes);
}
