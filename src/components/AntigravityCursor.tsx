"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Modal } from "@/components/Modal";
import {
  ANTIGRAVITY_FEELS,
  ANTIGRAVITY_MODES,
  AntigravityCursorController,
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
} from "@/lib/antigravity-cursor";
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

export function AntigravityCursorMount() {
  useEffect(() => {
    const initial = loadCursorPreferences();
    const controller = new AntigravityCursorController({
      ...initial,
      theme: "light",
      autoDetectElements: true,
      magneticPull: true,
      tiltCards: true,
    });

    const onPrefsChanged = (event: Event) => {
      const detail = (event as CustomEvent<AntigravityCursorPreferences>).detail;
      if (detail) {
        controller.applyPreferences(detail);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "g" && key !== "m" && key !== "f") return;
      event.preventDefault();
      const current = loadCursorPreferences();
      const updated: AntigravityCursorPreferences =
        key === "g"
          ? { ...current, enabled: !current.enabled }
          : key === "m"
            ? { ...current, mode: nextMode(current.mode) }
            : { ...current, feel: nextFeel(current.feel) };
      saveCursorPreferences(updated);
    };

    window.addEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
      window.removeEventListener("keydown", onKeyDown);
      controller.destroy();
    };
  }, []);

  return null;
}

export function AntigravityCursorControl() {
  const [open, setOpen] = useState(false);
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
    <>
      <button
        type="button"
        className="shell-footer-link"
        onClick={() => setOpen(true)}
        title="配置 Antigravity 反重力鼠标交互（Alt+G 开关 / Alt+M 切模式 / Alt+F 切手感）"
      >
        <Sparkles size={13} aria-hidden="true" />
        <span>光标交互{prefs.enabled ? ` · ${MODE_LABELS[prefs.mode]}` : "（已关闭）"}</span>
      </button>

      {open && (
        <Modal title="Antigravity 光标交互" onClose={() => setOpen(false)}>
          <div className={styles.panel}>
            <label className={styles.row}>
              <span className={styles.labelGroup}>
                <strong>启用反重力光标</strong>
                <span>Shadow DOM 隔离，静止自动 0% CPU 休眠，触控屏自动关闭</span>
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
                onClick={() => update(DEFAULT_CURSOR_PREFS)}
              >
                恢复默认
              </button>
              <button type="button" className="button primary" onClick={() => setOpen(false)}>
                完成
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
