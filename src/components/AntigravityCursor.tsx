"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import type { AntigravityCursorController } from "@/lib/antigravity-cursor";
import {
  ANTIGRAVITY_FEELS,
  ANTIGRAVITY_MODES,
  CURSOR_COLOR_PRESETS,
  CURSOR_PREFS_EVENT,
  DEFAULT_CURSOR_PREFS,
  loadCursorPreferences,
  nextFeel,
  nextMode,
  saveCursorPreferences,
  type AntigravityCursorFeel,
  type AntigravityCursorMode,
  type AntigravityCursorPreferences,
} from "@/lib/antigravity-cursor-prefs";
import styles from "@/components/AntigravityCursor.module.css";

const MODE_LABELS: Record<AntigravityCursorMode, string> = {
  orbit: "星轨失重",
  repel: "反重力场",
  attract: "引力透镜",
  minimal: "纯净光标",
};

const FEEL_LABELS: Record<AntigravityCursorFeel, string> = {
  silk: "丝滑失重",
  crisp: "利落精密",
  float: "深空漫游",
};

/**
 * 仅挂载在已登录工作台外壳（AppShell）中：
 * 默认关闭时不动态导入引擎模块、不创建 Shadow DOM、不注册指针监听；
 * 仅在用户主动开启时通过 import() 按需加载，关闭或卸载时立即销毁。
 */
export function AntigravityCursorMount() {
  useEffect(() => {
    let disposed = false;
    let loading = false;
    let controller: AntigravityCursorController | null = null;
    let latestPrefs = loadCursorPreferences();
    let lastPointer: { x: number; y: number } | null = null;

    const recordPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.pointerType === "pen") return;
      lastPointer = { x: event.clientX, y: event.clientY };
    };

    async function syncEngine(prefs: AntigravityCursorPreferences) {
      latestPrefs = prefs;

      if (!prefs.enabled) {
        if (controller) {
          controller.destroy();
          controller = null;
        }
        return;
      }

      if (controller) {
        controller.applyPreferences(prefs);
        return;
      }

      if (loading) return;
      loading = true;
      try {
        const mod = await import("@/lib/antigravity-cursor");
        if (disposed || !latestPrefs.enabled) return;
        controller = new mod.AntigravityCursorController({
          ...latestPrefs,
          theme: "auto",
          autoDetectElements: true,
          magneticPull: true,
          tiltCards: true,
          initialPosition: lastPointer,
        });
      } finally {
        loading = false;
      }
    }

    void syncEngine(latestPrefs);

    const onPrefsChanged = (event: Event) => {
      const detail = (event as CustomEvent<AntigravityCursorPreferences>).detail;
      if (detail) {
        void syncEngine(detail);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "g" && key !== "m" && key !== "f") return;
      const current = loadCursorPreferences();
      // 未开启时仅允许 Alt+G 快捷开启，避免误触 Alt+M / Alt+F
      if (!current.enabled && key !== "g") return;
      event.preventDefault();
      const updated: AntigravityCursorPreferences =
        key === "g"
          ? { ...current, enabled: !current.enabled }
          : key === "m"
            ? { ...current, mode: nextMode(current.mode) }
            : { ...current, feel: nextFeel(current.feel) };
      saveCursorPreferences(updated);
    };

    window.addEventListener("pointerdown", recordPointer, { passive: true, capture: true });
    window.addEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposed = true;
      window.removeEventListener("pointerdown", recordPointer, true);
      window.removeEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
      window.removeEventListener("keydown", onKeyDown);
      if (controller) {
        controller.destroy();
        controller = null;
      }
    };
  }, []);

  return null;
}

/**
 * 个人设置页（/settings）中的「光标交互」配置面板。
 */
export function AntigravityCursorSettingsSection() {
  const [prefs, setPrefs] = useState<AntigravityCursorPreferences>(DEFAULT_CURSOR_PREFS);

  useEffect(() => {
    const sync = () => setPrefs(loadCursorPreferences());
    const onPrefsChanged = (event: Event) => {
      const detail = (event as CustomEvent<AntigravityCursorPreferences>).detail;
      if (detail) setPrefs(detail);
    };
    sync();
    window.addEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
    return () => window.removeEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
  }, []);

  function update(patch: Partial<AntigravityCursorPreferences>) {
    const next: AntigravityCursorPreferences = { ...prefs, ...patch };
    setPrefs(next);
    saveCursorPreferences(next);
  }

  return (
    <section className="panel" aria-labelledby="cursor-heading">
      <div className="panel-header">
        <div>
          <h2 id="cursor-heading">光标交互</h2>
          <p>Antigravity 反重力鼠标交互，默认关闭，开启后按需加载且仅作用于工作台。</p>
        </div>
        <Sparkles size={21} aria-hidden="true" />
      </div>

      <div className={styles.panel}>
        <label className={styles.row}>
          <span className={styles.labelGroup}>
            <strong>启用反重力光标</strong>
            <span>仅保存在当前浏览器；Shadow DOM 隔离，静止 0% CPU 休眠，触控屏自动关闭</span>
          </span>
          <input
            type="checkbox"
            className={styles.toggle}
            checked={prefs.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
          />
        </label>

        <div className={styles.section}>
          <span className={styles.sectionTitle}>物理场模式</span>
          <div className={styles.chips}>
            {ANTIGRAVITY_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                className={`${styles.chip} ${prefs.mode === mode ? styles.chipActive : ""}`}
                onClick={() => update({ mode })}
              >
                {MODE_LABELS[mode]}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.section}>
          <span className={styles.sectionTitle}>二阶弹簧手感</span>
          <div className={styles.chips}>
            {ANTIGRAVITY_FEELS.map((feel) => (
              <button
                key={feel}
                type="button"
                className={`${styles.chip} ${prefs.feel === feel ? styles.chipActive : ""}`}
                onClick={() => update({ feel })}
              >
                {FEEL_LABELS[feel]}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.section}>
          <span className={styles.sectionTitle}>光环配色</span>
          <div className={styles.chips}>
            {CURSOR_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`${styles.chip} ${prefs.color === preset.color ? styles.chipActive : ""}`}
                onClick={() => update({ color: preset.color, secondaryColor: preset.secondaryColor })}
              >
                <span className={styles.swatchDot} style={{ backgroundColor: preset.color }} />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        <label className={styles.row}>
          <span className={styles.labelGroup}>
            <strong>隐藏系统默认指针</strong>
            <span>关闭后保留系统箭头并与轨道环叠加显示</span>
          </span>
          <input
            type="checkbox"
            className={styles.toggle}
            checked={prefs.hideNativeCursor}
            onChange={(e) => update({ hideNativeCursor: e.target.checked })}
          />
        </label>

        <label className={styles.row}>
          <span className={styles.labelGroup}>
            <strong>星尘尾迹与长按蓄力脉冲</strong>
            <span>仅在空白区长按触发，框选文字与输入时自动抑制</span>
          </span>
          <input
            type="checkbox"
            className={styles.toggle}
            checked={prefs.enableParticles && prefs.enableVortex}
            onChange={(e) => update({ enableParticles: e.target.checked, enableVortex: e.target.checked })}
          />
        </label>

        <div className={styles.shortcuts}>
          <span>快捷键：</span>
          <code>Alt + G</code>
          <span>开关</span>
          <code>Alt + M</code>
          <span>切换物理场</span>
          <code>Alt + F</code>
          <span>切换手感</span>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="button"
            disabled={!prefs.enabled && prefs.mode === DEFAULT_CURSOR_PREFS.mode && prefs.feel === DEFAULT_CURSOR_PREFS.feel && prefs.color === DEFAULT_CURSOR_PREFS.color && prefs.hideNativeCursor === DEFAULT_CURSOR_PREFS.hideNativeCursor && prefs.enableParticles === DEFAULT_CURSOR_PREFS.enableParticles && prefs.enableVortex === DEFAULT_CURSOR_PREFS.enableVortex}
            onClick={() => update(DEFAULT_CURSOR_PREFS)}
          >
            恢复默认（关闭）
          </button>
        </div>
      </div>
    </section>
  );
}
