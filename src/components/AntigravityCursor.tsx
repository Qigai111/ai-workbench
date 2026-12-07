"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { AntigravityCursorController } from "@/lib/antigravity-cursor";
import {
  ANTIGRAVITY_FEELS,
  ANTIGRAVITY_MODES,
  ANTIGRAVITY_STYLES,
  CURSOR_COLOR_PRESETS,
  CURSOR_PREFS_EVENT,
  CURSOR_PREFS_STORAGE_KEY,
  DEFAULT_CURSOR_PREFS,
  loadCursorPreferences,
  nextFeel,
  nextMode,
  saveCursorPreferences,
  type AntigravityCursorFeel,
  type AntigravityCursorMode,
  type AntigravityCursorPreferences,
  type AntigravityCursorStyle,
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

const STYLE_LABELS: Record<AntigravityCursorStyle, string> = {
  orbital: "星环轨道",
  reticle: "精密准星",
  dot: "极简光点",
};

function StyleGlyph({ style }: { style: AntigravityCursorStyle }) {
  if (style === "reticle") {
    return (
      <svg className={styles.styleIcon} width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.3" opacity="0.82" />
        <path d="M8 1.2V3.6M8 12.4V14.8M1.2 8H3.6M12.4 8H14.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        <circle cx="8" cy="8" r="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (style === "dot") {
    return (
      <svg className={styles.styleIcon} width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="5.5" fill="currentColor" opacity="0.2" />
        <circle cx="8" cy="8" r="2.6" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg className={styles.styleIcon} width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.3" opacity="0.88" />
      <circle cx="8" cy="8" r="1.8" fill="currentColor" />
    </svg>
  );
}

const PULSE_EVENT = "ai-workbench:ag-cursor-pulse";

function SwitchToggle({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`${styles.switch} ${checked ? styles.switchOn : ""}`}
      onClick={onToggle}
    >
      <span className={styles.switchThumb} />
    </button>
  );
}

/**
 * 仅挂载在已登录工作台外壳（AppShell）中：
 * 默认关闭时不动态导入引擎模块、不创建 Shadow DOM、不注册指针监听；
 * 仅在用户主动开启时通过 import() 按需加载，关闭或卸载时立即销毁。
 */
export function AntigravityCursorMount() {
  const pathname = usePathname();
  const toast = useToast();
  const toastRef = useRef(toast);
  const controllerRef = useRef<AntigravityCursorController | null>(null);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  // 路由切换时立刻清理旧页面残留悬停与磁吸态
  useEffect(() => {
    controllerRef.current?.onRouteChange();
  }, [pathname]);

  useEffect(() => {
    let disposed = false;
    let loading = false;
    let latestPrefs = loadCursorPreferences();
    let lastPointer: { x: number; y: number } | null = null;

    const recordPointer = (event: PointerEvent) => {
      if (controllerRef.current || event.pointerType === "touch" || event.pointerType === "pen") return;
      if (lastPointer) {
        lastPointer.x = event.clientX;
        lastPointer.y = event.clientY;
      } else {
        lastPointer = { x: event.clientX, y: event.clientY };
      }
    };

    async function syncEngine(prefs: AntigravityCursorPreferences) {
      latestPrefs = prefs;

      if (!prefs.enabled) {
        if (controllerRef.current) {
          controllerRef.current.destroy();
          controllerRef.current = null;
        }
        return;
      }

      if (controllerRef.current) {
        controllerRef.current.applyPreferences(prefs);
        return;
      }

      if (loading) return;
      loading = true;
      try {
        const mod = await import("@/lib/antigravity-cursor");
        if (disposed || !latestPrefs.enabled) return;
        controllerRef.current = new mod.AntigravityCursorController({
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

    const onPulseRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ x?: number; y?: number; power?: number; harmonic?: boolean }>).detail;
      controllerRef.current?.pulse(detail?.x, detail?.y, detail?.power ?? 1.35, detail?.harmonic ?? true);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "g" && key !== "m" && key !== "f") return;
      const current = loadCursorPreferences();
      // 未开启时仅允许 Alt+G 快捷开启，避免误触 Alt+M / Alt+F
      if (!current.enabled && key !== "g") return;
      event.preventDefault();
      if (key === "g") {
        const nextEnabled = !current.enabled;
        saveCursorPreferences({ ...current, enabled: nextEnabled });
        toastRef.current.info(nextEnabled ? "已开启反重力光标" : "已关闭反重力光标");
      } else if (key === "m") {
        const mode = nextMode(current.mode);
        saveCursorPreferences({ ...current, mode });
        toastRef.current.info(`光标物理场：${MODE_LABELS[mode]}`);
      } else {
        const feel = nextFeel(current.feel);
        saveCursorPreferences({ ...current, feel });
        toastRef.current.info(`光标手感：${FEEL_LABELS[feel]}`);
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === CURSOR_PREFS_STORAGE_KEY) {
        void syncEngine(loadCursorPreferences());
      }
    };

    window.addEventListener("pointerdown", recordPointer, { passive: true, capture: true });
    window.addEventListener("pointermove", recordPointer, { passive: true, capture: true });
    window.addEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
    window.addEventListener(PULSE_EVENT, onPulseRequest);
    window.addEventListener("storage", onStorage);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposed = true;
      window.removeEventListener("pointerdown", recordPointer, true);
      window.removeEventListener("pointermove", recordPointer, true);
      window.removeEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
      window.removeEventListener(PULSE_EVENT, onPulseRequest);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("keydown", onKeyDown);
      if (controllerRef.current) {
        controllerRef.current.destroy();
        controllerRef.current = null;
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
    const onStorage = (event: StorageEvent) => {
      if (event.key === CURSOR_PREFS_STORAGE_KEY) sync();
    };
    sync();
    window.addEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CURSOR_PREFS_EVENT, onPrefsChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function update(patch: Partial<AntigravityCursorPreferences>) {
    const next: AntigravityCursorPreferences = { ...prefs, ...patch };
    setPrefs(next);
    saveCursorPreferences(next);
  }

  const isDefault =
    prefs.enabled === DEFAULT_CURSOR_PREFS.enabled &&
    prefs.mode === DEFAULT_CURSOR_PREFS.mode &&
    prefs.feel === DEFAULT_CURSOR_PREFS.feel &&
    prefs.style === DEFAULT_CURSOR_PREFS.style &&
    prefs.color === DEFAULT_CURSOR_PREFS.color &&
    prefs.ringSize === DEFAULT_CURSOR_PREFS.ringSize &&
    prefs.intensity === DEFAULT_CURSOR_PREFS.intensity &&
    prefs.hideNativeCursor === DEFAULT_CURSOR_PREFS.hideNativeCursor &&
    prefs.enableParticles === DEFAULT_CURSOR_PREFS.enableParticles &&
    prefs.enableVortex === DEFAULT_CURSOR_PREFS.enableVortex &&
    prefs.enableCardLevitation === DEFAULT_CURSOR_PREFS.enableCardLevitation;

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
        <div className={styles.row}>
          <span className={styles.labelGroup}>
            <strong>启用反重力光标</strong>
            <span>仅保存在当前浏览器；Shadow DOM 隔离，静止 0% CPU 休眠，触控屏与弹窗内自动退让</span>
          </span>
          <SwitchToggle
            checked={prefs.enabled}
            label="启用反重力光标"
            onToggle={() => update({ enabled: !prefs.enabled })}
          />
        </div>

        <div className={`${styles.configBody} ${prefs.enabled ? "" : styles.configBodyMuted}`}>
          <div className={styles.section}>
            <span className={styles.sectionTitle}>光标外观</span>
            <div className={styles.chips}>
              {ANTIGRAVITY_STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  className={`${styles.chip} ${prefs.style === style ? styles.chipActive : ""}`}
                  onClick={() => update({ style })}
                >
                  <StyleGlyph style={style} />
                  <span>{STYLE_LABELS[style]}</span>
                </button>
              ))}
            </div>
          </div>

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
                  <span
                    className={styles.swatchDot}
                    style={{
                      background: `linear-gradient(135deg, ${preset.color} 0%, ${preset.secondaryColor} 100%)`,
                    }}
                  />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.sliderGrid}>
            <label className={styles.sliderField}>
              <span className={styles.sliderHead}>
                <span>光环尺寸</span>
                <strong>{prefs.ringSize}px</strong>
              </span>
              <input
                type="range"
                className={styles.range}
                min={22}
                max={46}
                step={2}
                value={prefs.ringSize}
                onChange={(e) => update({ ringSize: Number(e.target.value) })}
              />
            </label>
            <label className={styles.sliderField}>
              <span className={styles.sliderHead}>
                <span>动效强度</span>
                <strong>{Math.round(prefs.intensity * 100)}%</strong>
              </span>
              <input
                type="range"
                className={styles.range}
                min={0.4}
                max={1.4}
                step={0.1}
                value={prefs.intensity}
                onChange={(e) => update({ intensity: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className={styles.row}>
            <span className={styles.labelGroup}>
              <strong>隐藏系统默认指针</strong>
              <span>关闭后保留系统箭头并与轨道环叠加显示</span>
            </span>
            <SwitchToggle
              checked={prefs.hideNativeCursor}
              label="隐藏系统默认指针"
              onToggle={() => update({ hideNativeCursor: !prefs.hideNativeCursor })}
            />
          </div>

          <div className={styles.row}>
            <span className={styles.labelGroup}>
              <strong>全页卡片微重力悬浮与聚光灯</strong>
              <span>全站业务卡片启用 4° 克制 3D 微悬浮、径向聚光灯与悬浮微标</span>
            </span>
            <SwitchToggle
              checked={prefs.enableCardLevitation}
              label="全页卡片微重力悬浮与聚光灯"
              onToggle={() => update({ enableCardLevitation: !prefs.enableCardLevitation })}
            />
          </div>

          <div className={styles.row}>
            <span className={styles.labelGroup}>
              <strong>星尘尾迹与长按蓄力脉冲</strong>
              <span>仅在空白区长按触发，框选文字与输入时自动抑制</span>
            </span>
            <SwitchToggle
              checked={prefs.enableParticles && prefs.enableVortex}
              label="星尘尾迹与长按蓄力脉冲"
              onToggle={() => {
                const next = !(prefs.enableParticles && prefs.enableVortex);
                update({ enableParticles: next, enableVortex: next });
              }}
            />
          </div>

          <div
            className={styles.playground}
            data-ag-spotlight=""
            data-ag-label="光效试玩台"
            style={
              {
                "--cursor-preview-a": prefs.color,
                "--cursor-preview-b": prefs.secondaryColor,
              } as CSSProperties
            }
          >
            <div className={styles.playgroundHead}>
              <strong className={styles.playgroundTitle}>
                <span className={styles.liveDot} />
                即时光学试玩台
              </strong>
              <span className={styles.playgroundMeta}>
                {prefs.enabled
                  ? `${STYLE_LABELS[prefs.style]} · ${MODE_LABELS[prefs.mode]} · ${FEEL_LABELS[prefs.feel]}`
                  : "开启上方开关后可在此试手感"}
              </span>
            </div>
            <div className={styles.playgroundRow}>
              <button
                type="button"
                className="button small primary"
                data-ag-magnetic="0.24"
                data-ag-label="双层脉冲"
                onClick={(event) => {
                  if (!prefs.enabled) {
                    update({ enabled: true });
                    return;
                  }
                  window.dispatchEvent(
                    new CustomEvent(PULSE_EVENT, {
                      detail: { x: event.clientX, y: event.clientY, power: 1.4, harmonic: true },
                    }),
                  );
                }}
              >
                {prefs.enabled ? "点击释放双层脉冲" : "一键开启并体验"}
              </button>
              <span className={styles.sampleText} data-ag-cursor="text">
                划过这段文字感受激光游标
              </span>
              <a
                href="https://github.com/glong888/ai-workbench"
                target="_blank"
                rel="noopener noreferrer"
                className="button small"
              >
                外链微标示例
              </a>
              <button type="button" className="button small" disabled>
                禁用态示例
              </button>
            </div>
            <div className={styles.previewGrid}>
              <div className={styles.previewCard} data-ag-tilt="" data-ag-spotlight="" data-ag-label="微悬浮预览">
                <strong>4° 微重力光学卡片</strong>
                <span>划过卡片边缘体验 1px 扫光边框、双色聚光灯与磨砂微标</span>
              </div>
              <div className={styles.previewZoomCard} data-ag-zoom="" data-ag-label="光学取景">
                <strong>光学取景镜 & 长按蓄力</strong>
                <span>悬停切换取景放大镜，或在空白处长按释放奇点脉冲</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.shortcuts}>
          <span>快捷键：</span>
          <kbd className={styles.kbd}>Alt + G</kbd>
          <span>开关</span>
          <kbd className={styles.kbd}>Alt + M</kbd>
          <span>切换物理场</span>
          <kbd className={styles.kbd}>Alt + F</kbd>
          <span>切换手感</span>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="button"
            disabled={isDefault}
            onClick={() => update(DEFAULT_CURSOR_PREFS)}
          >
            恢复默认（关闭）
          </button>
        </div>
      </div>
    </section>
  );
}
