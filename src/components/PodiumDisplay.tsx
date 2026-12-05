"use client";

import { AvatarDisplay } from "./AvatarDisplay";
import { formatUsageCount } from "@/lib/usage-format";
import styles from "./PodiumDisplay.module.css";

interface PodiumMember {
  userId: number;
  label: string;
  tokens: number | null;
  avatarData?: string;
  currentQuote?: string;
}

interface PodiumDisplayProps {
  members: PodiumMember[];
}

export function PodiumDisplay({ members }: PodiumDisplayProps) {
  // 按 tokens 排序，获取前三名
  const ranked = [...members]
    .filter((m) => m.tokens !== null && m.tokens > 0)
    .sort((a, b) => (b.tokens || 0) - (a.tokens || 0))
    .slice(0, 3);

  if (ranked.length === 0) {
    return null;
  }

  const [top1, top2, top3] = ranked;

  return (
    <div className={styles.podium}>
      <div className={styles.podiumStage}>
        {/* TOP-2 左侧 */}
        {top2 && (
          <div className={`${styles.podiumItem} ${styles.second}`}>
            <div className={styles.rank}>2</div>
            <AvatarDisplay avatarData={top2.avatarData} userId={top2.userId} size="medium" />
            <div className={styles.name}>{top2.label}</div>
            <div className={styles.tokens}>{formatUsageCount(top2.tokens || 0)}</div>
            <div className={styles.tokensLabel}>tokens</div>
          </div>
        )}

        {/* TOP-1 居中 */}
        <div className={`${styles.podiumItem} ${styles.first}`}>
          <div className={styles.crown}>👑</div>
          <div className={styles.rank}>1</div>
          <AvatarDisplay avatarData={top1.avatarData} userId={top1.userId} size="large" />
          <div className={styles.name}>{top1.label}</div>
          <div className={styles.tokens}>{formatUsageCount(top1.tokens || 0)}</div>
          <div className={styles.tokensLabel}>tokens</div>
          {top1.currentQuote && (
            <div className={styles.quote}>
              <span className={styles.quoteIcon}>"</span>
              {top1.currentQuote}
              <span className={styles.quoteIcon}>"</span>
            </div>
          )}
        </div>

        {/* TOP-3 右侧 */}
        {top3 && (
          <div className={`${styles.podiumItem} ${styles.third}`}>
            <div className={styles.rank}>3</div>
            <AvatarDisplay avatarData={top3.avatarData} userId={top3.userId} size="medium" />
            <div className={styles.name}>{top3.label}</div>
            <div className={styles.tokens}>{formatUsageCount(top3.tokens || 0)}</div>
            <div className={styles.tokensLabel}>tokens</div>
          </div>
        )}
      </div>
    </div>
  );
}
