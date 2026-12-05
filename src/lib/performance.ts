/**
 * 性能优化工具：防抖和节流
 */

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 防抖函数
 * @param func 要防抖的函数
 * @param delay 延迟时间（毫秒）
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (this: unknown, ...args: Parameters<T>) {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }

    timeoutId = setTimeout(() => {
      func.apply(this, args);
      timeoutId = null;
    }, delay);
  };
}

/**
 * 节流函数
 * @param func 要节流的函数
 * @param limit 时间限制（毫秒）
 */
export function throttle<T extends (...args: unknown[]) => unknown>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle = false;

  return function (this: unknown, ...args: Parameters<T>) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => {
        inThrottle = false;
      }, limit);
    }
  };
}

/**
 * 防抖Hook
 * @param callback 要防抖的回调函数
 * @param delay 延迟时间（毫秒）
 */
export function useDebounce<Args extends unknown[]>(
  callback: (...args: Args) => unknown,
  delay: number
): (...args: Args) => void {
  const callbackRef = useRef(callback);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  useEffect(() => () => clearTimeout(timer.current), [delay]);

  return useCallback((...args: Args) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => callbackRef.current(...args), delay);
  }, [delay]);
}

/**
 * 节流Hook
 * @param callback 要节流的回调函数
 * @param limit 时间限制（毫秒）
 */
export function useThrottle<Args extends unknown[]>(
  callback: (...args: Args) => unknown,
  limit: number
): (...args: Args) => void {
  const callbackRef = useRef(callback);
  const lastCall = useRef(-Infinity);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  useEffect(() => {
    lastCall.current = -Infinity;
  }, [limit]);

  return useCallback((...args: Args) => {
    const now = performance.now();
    if (now - lastCall.current < limit) return;
    lastCall.current = now;
    callbackRef.current(...args);
  }, [limit]);
}

/**
 * 防抖值Hook（用于输入框等场景）
 * @param value 要防抖的值
 * @param delay 延迟时间（毫秒）
 */
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}
