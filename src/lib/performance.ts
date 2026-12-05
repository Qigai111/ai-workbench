/**
 * 性能优化工具：防抖和节流
 */

import { useCallback, useEffect, useRef } from "react";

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
export function useDebounce<T extends (...args: unknown[]) => unknown>(
  callback: T,
  delay: number
): (...args: Parameters<T>) => void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debouncedCallback = useCallback(
    debounce((...args: unknown[]) => {
      callbackRef.current(...(args as Parameters<T>));
    }, delay),
    [delay]
  );

  return debouncedCallback as (...args: Parameters<T>) => void;
}

/**
 * 节流Hook
 * @param callback 要节流的回调函数
 * @param limit 时间限制（毫秒）
 */
export function useThrottle<T extends (...args: unknown[]) => unknown>(
  callback: T,
  limit: number
): (...args: Parameters<T>) => void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const throttledCallback = useCallback(
    throttle((...args: unknown[]) => {
      callbackRef.current(...(args as Parameters<T>));
    }, limit),
    [limit]
  );

  return throttledCallback as (...args: Parameters<T>) => void;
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

// useState import
import { useState } from "react";
