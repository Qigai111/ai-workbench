"use client";

import { useState } from "react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import type { ReleaseNote } from "@/lib/release-notes";

const endpoint = "/api/releases";
const releaseTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
type ReleaseStatus = { releaseId: number; readId: number; notes: ReleaseNote[] };

export function ReleaseNotice() {
  const { data } = useApi<ReleaseStatus | null>(endpoint, null);
  const [showHistory, setShowHistory] = useState(false);
  const [acknowledged, setAcknowledged] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!data?.notes.length) return null;
  const releaseId = data.releaseId;
  const unread = Math.max(data.readId, acknowledged) < releaseId;
  const entries = showHistory ? data.notes : data.notes.slice(0, 1);

  async function close() {
    if (saving) return;
    if (!unread) {
      setShowHistory(false);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest<{ readId: number }>(endpoint, { method: "POST", body: JSON.stringify({ releaseId }) });
      setAcknowledged(result.readId);
      setShowHistory(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "未能记录已读，请重试");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button className="shell-footer-link release-log-button" type="button" onClick={() => setShowHistory(true)}>更新日志</button>
    {(unread || showHistory) && <Modal title={showHistory ? "更新日志" : "网站更新了"} onClose={() => void close()}>
      <div className="release-notes">
        {entries.map((entry) => <section className="release-note" key={entry.id}>
          <div className="release-note-meta">
            <span className="tag cyan">v{entry.version}</span>
            <time className="secondary-text" dateTime={entry.publishedAt}>{releaseTime.format(new Date(entry.publishedAt))} 发布（北京时间）</time>
          </div>
          <h3>{entry.title}</h3>
          <ul>{entry.changes.map((change) => <li key={change.title}>
            <strong>{change.title}</strong>
            <p>{change.description}</p>
          </li>)}</ul>
        </section>)}
        {error && <p className="notice" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button primary" disabled={saving} onClick={() => void close()}>{saving ? "正在保存…" : "知道了"}</button>
        </div>
      </div>
    </Modal>}
  </>;
}
