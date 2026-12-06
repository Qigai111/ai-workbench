"use client";

import { useState, useEffect } from "react";
import styles from "./YesterdayChampion.module.css";

interface ChampionStatus {
  isChampionToday: boolean;
  hasQuote: boolean;
  yesterdayChampion: { name: string; quote: string } | null;
}

export function YesterdayChampion() {
  const [status, setStatus] = useState<ChampionStatus | null>(null);

  useEffect(() => {
    fetch("/api/me/champion-status")
      .then((res) => res.json())
      .then((data) => setStatus(data))
      .catch(() => setStatus(null));
  }, []);

  if (!status?.yesterdayChampion) {
    return null;
  }

  const { name, quote } = status.yesterdayChampion;

  return (
    <div className={styles.container} data-ag-tilt="" data-ag-tilt-max="4" data-ag-label="冠军">
      <div className={styles.header}>
        <span className={styles.icon}>🏆</span>
        <h3 className={styles.title}>昨日冠军</h3>
      </div>
      <div className={styles.content}>
        <div className={styles.name}>{name}</div>
        <div className={styles.quote}>
          <span className={styles.quoteIcon}>&ldquo;</span>
          {quote}
          <span className={styles.quoteIcon}>&rdquo;</span>
        </div>
      </div>
    </div>
  );
}
