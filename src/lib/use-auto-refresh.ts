/**
 * 数据刷新优化Hook
 */

import { useEffect, useCallback, useRef, useState } from "react";

export interface UseAutoRefreshOptions {
  interval?: number; // 自动刷新间隔（毫秒），默认5分钟
  staleTime?: number; // 数据被认为过期的时间（毫秒），默认5分钟
  enabled?: boolean; // 是否启用自动刷新，默认true
}

/**
 * 自动刷新Hook
 * @param refreshFn 刷新函数
 * @param options 配置选项
 */
export function useAutoRefresh(
  refreshFn: () => void | Promise<void>,
  options: UseAutoRefreshOptions = {}
) {
  const { interval = 300_000, staleTime = 300_000, enabled = true } = options;
  const [isStale, setIsStale] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(Date.now);
  const isRefreshingRef = useRef(false);

  const refresh = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    try {
      await refreshFn();
      setLastRefresh(Date.now());
      setIsStale(false);
    } finally {
      isRefreshingRef.current = false;
    }
  }, [refreshFn]);

  // 检查数据是否过期
  useEffect(() => {
    if (!enabled) return;

    const checkStale = () => {
      const elapsed = Date.now() - lastRefresh;
      setIsStale(elapsed > staleTime);
    };

    const initialCheck = setTimeout(checkStale, 0);
    const timer = setInterval(checkStale, 60_000); // 每分钟检查一次

    return () => {
      clearTimeout(initialCheck);
      clearInterval(timer);
    };
  }, [staleTime, enabled, lastRefresh]);

  // 自动刷新
  useEffect(() => {
    if (!enabled || !interval) return;

    const timer = setInterval(() => {
      // 只在页面可见时自动刷新
      if (!document.hidden) {
        void refresh();
      }
    }, interval);

    return () => clearInterval(timer);
  }, [interval, enabled, refresh]);

  // 页面重新可见时刷新（如果数据已过期）
  useEffect(() => {
    if (!enabled) return;

    const handleVisibilityChange = () => {
      if (!document.hidden && isStale) {
        void refresh();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [enabled, isStale, refresh]);

  return {
    refresh,
    isStale,
    lastRefresh,
  };
}
