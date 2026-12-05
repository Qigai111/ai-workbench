"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, ExternalLink, GitPullRequest, MessageSquarePlus, Send } from "lucide-react";
import { apiRequest } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import { PROJECT_GITHUB_REPO, PROJECT_GITHUB_URL } from "@/lib/navigation";
import {
  describeFeedbackPage,
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_META,
  FEEDBACK_STATUS_META,
  type FeedbackCategory,
  type FeedbackRecord,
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

export function FeedbackModal({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  const [category, setCategory] = useState<FeedbackCategory>("ux");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [history, setHistory] = useState<FeedbackRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ items: FeedbackRecord[] }>("/api/feedback", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => {
        if (!controller.signal.aborted) setHistory(res.items);
      })
      .catch(() => {
        // Non-blocking: user can still submit new feedback even if history fails to load.
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingHistory(false);
      });
    return () => controller.abort();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmed = content.trim();
    if (trimmed.length < 3) {
      setError("请至少写 3 个字描述你的体验或建议");
      return;
    }
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const res = await apiRequest<{ item: FeedbackRecord; items: FeedbackRecord[] }>("/api/feedback", {
        method: "POST",
        body: JSON.stringify({
          category,
          content: trimmed,
          pagePath: pathname,
        }),
      });
      setContent("");
      setHistory(res.items);
      setSuccess("已收到你的反馈！站长会在管理后台统一查看并持续优化。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "提交失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  const pageLabel = describeFeedbackPage(pathname);

  return (
    <Modal title="意见反馈与体验建议" onClose={() => { if (!submitting) onClose(); }}>
      <div className="form" style={{ gap: 16 }}>
        <div className={styles.metaRow} style={{ justifyContent: "space-between", alignItems: "center" }}>
          <span className="tag cyan">
            <MessageSquarePlus size={13} aria-hidden="true" />
            当前页面：{pageLabel ? `${pageLabel} (${pathname})` : pathname || "/"}
          </span>
          <a
            href={PROJECT_GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="shell-footer-repo"
            style={{ fontSize: 12.5, padding: "4px 10px" }}
            title="前往 GitHub 仓库直接参与源码维护、提 Issue 或 PR"
          >
            <GitPullRequest size={13} aria-hidden="true" />
            <span>直接改代码 / 提 PR · {PROJECT_GITHUB_REPO}</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
          <div className="field">
            <label>反馈类型</label>
            <div className={styles.chipRow} role="group" aria-label="选择反馈类型">
              {FEEDBACK_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={styles.chipBtn}
                  aria-pressed={category === cat}
                  onClick={() => setCategory(cat)}
                >
                  {FEEDBACK_CATEGORY_META[cat].label}
                </button>
              ))}
            </div>
            <span className="secondary-text" style={{ fontSize: 13 }}>
              {FEEDBACK_CATEGORY_META[category].hint}
            </span>
          </div>

          <label className="field">
            <span>具体描述（支持多行）</span>
            <textarea
              name="content"
              rows={4}
              minLength={3}
              maxLength={2000}
              required
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (error) setError("");
                if (success) setSuccess("");
              }}
              placeholder="哪里用起来不顺手、页面报错或显示异常，或者希望加什么功能，直接写下来即可…"
            />
            <span className="secondary-text" style={{ fontSize: 12.5, textAlign: "right" }}>
              {content.trim().length} / 2000
            </span>
          </label>

          {error && <p className="notice" role="alert" style={{ margin: 0 }}>{error}</p>}
          {success && (
            <p className="notice" role="status" style={{ margin: 0, color: "var(--forest)", background: "var(--accent-soft)", borderColor: "var(--accent-line)", display: "flex", alignItems: "center", gap: 8 }}>
              <CheckCircle2 size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{success}</span>
            </p>
          )}

          <div className="form-actions" style={{ paddingTop: 0 }}>
            <button type="button" className="button" disabled={submitting} onClick={onClose}>
              关闭
            </button>
            <button className="button primary" disabled={submitting}>
              <Send size={14} aria-hidden="true" />
              {submitting ? "提交中…" : "提交反馈"}
            </button>
          </div>
        </form>

        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "grid", gap: 10 }}>
          <div className={styles.cardHead} style={{ alignItems: "center" }}>
            <strong style={{ fontSize: 14.5 }}>我提交过的反馈</strong>
            <span className="secondary-text" style={{ fontSize: 13 }}>
              {loadingHistory ? "加载中…" : `共 ${history.length} 条`}
            </span>
          </div>
          {!loadingHistory && history.length === 0 ? (
            <p className="secondary-text" style={{ margin: 0, fontSize: 13.5 }}>
              还没有提交过反馈，有任何不顺手的地方欢迎随时提出。
            </p>
          ) : (
            <div style={{ display: "grid", gap: 8, maxHeight: 240, overflowY: "auto" }}>
              {history.map((item) => {
                const st = FEEDBACK_STATUS_META[item.status];
                return (
                  <div
                    key={item.id}
                    style={{
                      padding: "10px 12px",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-md)",
                      background: "var(--panel-soft)",
                      display: "grid",
                      gap: 6,
                    }}
                  >
                    <div className={styles.metaRow} style={{ justifyContent: "space-between" }}>
                      <div className={styles.metaRow}>
                        <span className="tag" style={{ fontSize: 12 }}>
                          {FEEDBACK_CATEGORY_META[item.category].label}
                        </span>
                        <span className={`tag ${st.tone}`} style={{ fontSize: 12 }}>
                          {st.label}
                        </span>
                      </div>
                      <span className="secondary-text" style={{ fontSize: 12.5 }}>
                        {formatIso(item.createdAt)}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: 14, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {item.content}
                    </p>
                    {item.adminNote && (
                      <div
                        style={{
                          padding: "7px 10px",
                          borderRadius: "var(--radius-sm)",
                          background: "var(--accent-soft)",
                          border: "1px solid var(--accent-line)",
                          fontSize: 13,
                          color: "var(--forest)",
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                        }}
                      >
                        <strong>站长回复：</strong>
                        {item.adminNote}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
