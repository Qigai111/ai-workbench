"use client";

import { useState } from "react";
import { Check, MessageSquareText, RefreshCw, Trash2 } from "lucide-react";
import { apiRequest } from "@/components/ClientPage";
import {
  describeFeedbackPage,
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_META,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_META,
  type FeedbackCategory,
  type FeedbackCounts,
  type FeedbackRecord,
  type FeedbackStatus,
} from "@/lib/feedback";
import styles from "@/app/(workbench)/discover/discover.module.css";

const dateFmt = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function formatIso(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? dateFmt.format(new Date(ms)) : iso;
}

function FeedbackRowEditor({
  item,
  busy,
  onSave,
  onDelete,
}: {
  item: FeedbackRecord;
  busy: boolean;
  onSave: (id: number, status: FeedbackStatus, adminNote: string) => Promise<void>;
  onDelete: (item: FeedbackRecord) => Promise<void>;
}) {
  const [status, setStatus] = useState<FeedbackStatus>(item.status);
  const [note, setNote] = useState(item.adminNote);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const dirty = status !== item.status || note.trim() !== item.adminNote.trim();
  const st = FEEDBACK_STATUS_META[item.status];
  const pageTitle = describeFeedbackPage(item.pagePath);

  async function save() {
    if (saving || busy) return;
    setSaving(true);
    try {
      await onSave(item.id, status, note.trim());
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 1800);
    } finally {
      setSaving(false);
    }
  }

  return (
    <article
      style={{
        padding: "14px 16px",
        border: "1px solid var(--line)",
        borderRadius: "var(--radius-md)",
        background: item.status === "open" ? "var(--panel)" : "var(--panel-soft)",
        display: "grid",
        gap: 10,
        minWidth: 0,
      }}
    >
      <div className={styles.cardHead} style={{ alignItems: "center", gap: 8 }}>
        <div className={styles.metaRow}>
          <strong style={{ fontSize: 14, color: "var(--text)" }}>#{item.id}</strong>
          <span className="tag">{FEEDBACK_CATEGORY_META[item.category].label}</span>
          <span className={`tag ${st.tone}`}>{st.label}</span>
          <span>
            提交人：<strong>{item.teamAlias ? `${item.teamAlias} (@${item.username})` : `@${item.username}`}</strong>
          </span>
          {item.pagePath && (
            <span className="tag" title={item.pagePath}>
              页面：{pageTitle && pageTitle !== item.pagePath ? `${pageTitle} (${item.pagePath})` : item.pagePath}
            </span>
          )}
        </div>
        <span className="secondary-text" style={{ fontSize: 13 }}>
          {formatIso(item.createdAt)}
        </span>
      </div>

      <p
        style={{
          margin: 0,
          fontSize: 14.5,
          lineHeight: 1.6,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          color: "var(--text)",
        }}
      >
        {item.content}
      </p>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
          paddingTop: 8,
          borderTop: "1px solid var(--line)",
        }}
      >
        <select
          aria-label={`反馈 #${item.id} 处理状态`}
          className="analytics-input"
          value={status}
          disabled={saving || busy}
          onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
          style={{ width: "auto", minWidth: 112 }}
        >
          {FEEDBACK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {FEEDBACK_STATUS_META[s].label}
            </option>
          ))}
        </select>

        <input
          type="text"
          aria-label={`反馈 #${item.id} 回复或备注`}
          className="analytics-input"
          value={note}
          disabled={saving || busy}
          maxLength={1000}
          onChange={(e) => setNote(e.target.value)}
          placeholder="填写站长回复或修改备注（用户可在反馈弹窗查看）"
          style={{ flex: "1 1 220px", minWidth: 0 }}
        />

        <div className={styles.actionRow}>
          <button
            type="button"
            className={dirty ? "button small primary" : "button small"}
            disabled={saving || busy || (!dirty && !savedFlag)}
            onClick={() => void save()}
          >
            {savedFlag && !dirty ? <Check size={13} aria-hidden="true" /> : null}
            {saving ? "保存中…" : savedFlag && !dirty ? "已保存" : "保存处理"}
          </button>
          <button
            type="button"
            className="button small danger"
            disabled={saving || busy}
            onClick={() => void onDelete(item)}
            aria-label={`删除反馈 #${item.id}`}
          >
            <Trash2 size={13} aria-hidden="true" />
            删除
          </button>
        </div>
      </div>
    </article>
  );
}

export function AdminFeedbackSection({
  items,
  counts,
  loading,
  error,
  onRefresh,
  onBanner,
  onError,
}: {
  items: FeedbackRecord[];
  counts: FeedbackCounts;
  loading: boolean;
  error: string;
  onRefresh: () => Promise<void>;
  onBanner: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<FeedbackCategory | "all">("all");
  const [busy, setBusy] = useState(false);

  const visibleItems = items.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    return true;
  });

  async function handleSave(id: number, status: FeedbackStatus, adminNote: string) {
    setBusy(true);
    onError("");
    onBanner("");
    try {
      await apiRequest("/api/admin/feedback", {
        method: "POST",
        body: JSON.stringify({ action: "update", id, status, adminNote }),
      });
      await onRefresh();
      onBanner(`已更新反馈 #${id} 状态为「${FEEDBACK_STATUS_META[status].label}」。`);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "保存处理失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: FeedbackRecord) {
    if (!window.confirm(`删除用户 @${item.username} 的反馈 #${item.id}？`)) return;
    setBusy(true);
    onError("");
    onBanner("");
    try {
      await apiRequest("/api/admin/feedback", {
        method: "POST",
        body: JSON.stringify({ action: "delete", id: item.id }),
      });
      await onRefresh();
      onBanner(`已删除反馈 #${item.id}。`);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "删除反馈失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={styles.card}
      id="admin-feedback"
      aria-labelledby="admin-feedback-heading"
      style={{ scrollMarginTop: 120 }}
    >
      <div className={styles.cardHead}>
        <div style={{ minWidth: 0 }}>
          <h2 id="admin-feedback-heading">
            用户反馈收集箱（共 {counts.all} 条）
          </h2>
          <p className={styles.cardSub}>
            成员在任意页面点击顶部「反馈」按钮提交的体验建议、问题与功能需求都会汇总到这里，便于统一排期修改并回复。
          </p>
        </div>
        <div className={styles.actionRow}>
          {counts.open > 0 && <span className="tag warn">待处理 {counts.open}</span>}
          {counts.in_progress > 0 && <span className="tag cyan">处理中 {counts.in_progress}</span>}
          <button
            type="button"
            className="button small"
            disabled={loading || busy}
            onClick={() => void onRefresh()}
          >
            <RefreshCw size={14} className={loading ? "sync-spinner" : undefined} aria-hidden="true" />
            刷新
          </button>
        </div>
      </div>

      {error && <p className="notice" role="alert" style={{ margin: 0 }}>{error}</p>}

      <div style={{ display: "grid", gap: 8 }}>
        <div className={styles.chipRow} role="group" aria-label="按状态筛选反馈">
          <button
            type="button"
            className={styles.chipBtn}
            aria-pressed={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
          >
            全部 ({counts.all})
          </button>
          {FEEDBACK_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              className={styles.chipBtn}
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
            >
              {FEEDBACK_STATUS_META[st].label} ({counts[st]})
            </button>
          ))}
        </div>

        <div className={styles.chipRow} role="group" aria-label="按类型筛选反馈">
          <button
            type="button"
            className={styles.chipBtn}
            aria-pressed={categoryFilter === "all"}
            onClick={() => setCategoryFilter("all")}
          >
            全部类型
          </button>
          {FEEDBACK_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={styles.chipBtn}
              aria-pressed={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
            >
              {FEEDBACK_CATEGORY_META[cat].label}
            </button>
          ))}
        </div>
      </div>

      {visibleItems.length === 0 ? (
        <div
          style={{
            padding: "24px 16px",
            textAlign: "center",
            border: "1px dashed var(--line)",
            borderRadius: "var(--radius-md)",
            color: "var(--muted)",
            display: "grid",
            justifyItems: "center",
            gap: 6,
          }}
        >
          <MessageSquareText size={20} aria-hidden="true" />
          <span>{counts.all === 0 ? "暂未收到用户反馈。" : "当前筛选条件下没有反馈记录。"}</span>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {visibleItems.map((item) => (
            <FeedbackRowEditor
              key={`${item.id}-${item.updatedAt}`}
              item={item}
              busy={busy}
              onSave={handleSave}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </section>
  );
}
