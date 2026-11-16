"use client";

import { useEffect, useState } from "react";
import type { DailyUsage } from "@/lib/types";

export function UsageTrend({ accountId, quotaPerUnit, currency }: { accountId: number; quotaPerUnit: number | null; currency: string }) {
  const [usage, setUsage] = useState<DailyUsage[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void fetch(`/api/accounts/${accountId}/usage`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { usage?: DailyUsage[]; error?: string };
        if (!response.ok) throw new Error(result.error || "读取历史失败");
        if (active) setUsage(result.usage || []);
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "读取历史失败"); });
    return () => { active = false; };
  }, [accountId]);

  if (error) return <div className="trend-empty">{error}</div>;
  if (usage.length === 0) return <div className="trend-empty">暂无 7 日历史</div>;
  const max = Math.max(1, ...usage.map((day) => day.consumedQuota || 0));
  return <div className="usage-trend" aria-label="最近 7 日消耗">
    {usage.map((day) => {
      const amount = day.consumedQuota || 0;
      const height = amount > 0 ? Math.max(8, amount / max * 60) : 3;
      const display = quotaPerUnit ? `${currency} ${(amount / quotaPerUnit).toFixed(2)}` : `${amount.toLocaleString()} quota`;
      return <div className="trend-column" key={day.usageDate} title={`${day.usageDate}: ${display} (${day.source})`}>
        <div className="trend-value">{quotaPerUnit ? (amount / quotaPerUnit).toFixed(2) : amount.toLocaleString()}</div>
        <div className={`trend-bar ${day.source === "estimate" ? "estimated" : ""}`} style={{ height }} />
        <div className="trend-date">{day.usageDate.slice(5).replace("-", "/")}</div>
      </div>;
    })}
  </div>;
}
