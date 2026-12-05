/**
 * 键盘快捷键Hook和工具
 */

import { useEffect, useRef } from "react";

export type KeyboardShortcut = {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  handler: (event: KeyboardEvent) => void;
  description?: string;
};

/**
 * 键盘快捷键Hook
 * @param shortcuts 快捷键配置数组
 * @param enabled 是否启用，默认true
 */
export function useKeyboardShortcuts(shortcuts: KeyboardShortcut[], enabled = true) {
  const shortcutsRef = useRef(shortcuts);
  useEffect(() => {
    shortcutsRef.current = shortcuts;
  }, [shortcuts]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // 忽略在输入框中的按键
      const target = event.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) {
        // 除了Escape，其他快捷键在输入框中不生效
        if (event.key !== "Escape") return;
      }

      for (const shortcut of shortcutsRef.current) {
        const keyMatch = event.key.toLowerCase() === shortcut.key.toLowerCase();
        const ctrlMatch = !shortcut.ctrlKey || event.ctrlKey;
        const metaMatch = !shortcut.metaKey || event.metaKey;
        const shiftMatch = !shortcut.shiftKey || event.shiftKey;
        const altMatch = !shortcut.altKey || event.altKey;

        if (keyMatch && ctrlMatch && metaMatch && shiftMatch && altMatch) {
          // 检查是否只按了指定的修饰键
          const hasCtrl = event.ctrlKey || event.metaKey;
          const hasShift = event.shiftKey;
          const hasAlt = event.altKey;
          const wantsModifiers = shortcut.ctrlKey || shortcut.metaKey || shortcut.shiftKey || shortcut.altKey;

          if (wantsModifiers) {
            // 如果配置了修饰键，确保没有多余的修饰键
            const extraModifiers = (hasCtrl && !shortcut.ctrlKey && !shortcut.metaKey) ||
                                  (hasShift && !shortcut.shiftKey) ||
                                  (hasAlt && !shortcut.altKey);
            if (extraModifiers) continue;
          } else if (hasCtrl || hasShift || hasAlt) {
            // 如果没配置修饰键，确保没有按修饰键
            continue;
          }

          event.preventDefault();
          shortcut.handler(event);
          break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}

/**
 * 通用快捷键：Escape关闭
 */
export function useEscapeKey(handler: () => void, enabled = true) {
  useKeyboardShortcuts([{ key: "Escape", handler }], enabled);
}

/**
 * 通用快捷键：Cmd/Ctrl+K
 */
export function useCmdK(handler: () => void, enabled = true) {
  useKeyboardShortcuts(
    [
      { key: "k", metaKey: true, handler },
      { key: "k", ctrlKey: true, handler },
    ],
    enabled
  );
}
