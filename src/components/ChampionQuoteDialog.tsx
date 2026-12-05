"use client";

import { useState, useEffect } from "react";
import styles from "./ChampionQuoteDialog.module.css";

interface ChampionStatus {
  isChampionToday: boolean;
  hasQuote: boolean;
  yesterdayChampion: { name: string; quote: string } | null;
}

export function ChampionQuoteDialog() {
  const [status, setStatus] = useState<ChampionStatus | null>(null);
  const [quote, setQuote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    fetch("/api/me/champion-status")
      .then((res) => res.json())
      .then((data) => setStatus(data))
      .catch(() => setStatus(null));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    
    if (!quote.trim()) {
      setError("请输入你的名言");
      return;
    }

    if (quote.length > 50) {
      setError("名言不能超过 50 字");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/me/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quote: quote.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "提交失败");
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (err) {
      setError("网络错误，请重试");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 只有当用户是今日冠军且未填写名言时才显示弹窗
  if (!status || !status.isChampionToday || status.hasQuote || success) {
    return null;
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.dialog}>
        <div className={styles.header}>
          <h2 className={styles.title}>🎉 恭喜你成为今日 AI 之王！</h2>
          <p className={styles.subtitle}>留下你的名言吧</p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.inputGroup}>
            <textarea
              className={styles.textarea}
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              placeholder="在此输入你的名言..."
              maxLength={50}
              rows={3}
              disabled={isSubmitting}
            />
            <div className={styles.charCount}>
              {quote.length} / 50 字
            </div>
          </div>

          {error && <div className={styles.error}>{error}</div>}
          {success && <div className={styles.success}>名言提交成功！页面即将刷新...</div>}

          <div className={styles.actions}>
            <button
              type="submit"
              className={styles.submitButton}
              disabled={isSubmitting || !quote.trim()}
            >
              {isSubmitting ? "提交中..." : "提交名言"}
            </button>
          </div>

          <p className={styles.hint}>
            温馨提示：名言限制在 50 字以内，且只能提交一次，请认真思考后再提交哦！
          </p>
        </form>
      </div>
    </div>
  );
}
