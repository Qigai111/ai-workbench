/**
 * Antigravity 光标轻量偏好与类型模块
 * 与物理引擎分离，确保默认关闭时首页零引擎代码加载与零 DOM 开销。
 */

export type AntigravityCursorMode = "orbit" | "repel" | "attract" | "minimal";
export type AntigravityCursorFeel = "silk" | "crisp" | "float";
export type AntigravityCursorStyle = "orbital" | "reticle" | "dot";
export type AntigravityCursorTheme = "auto" | "light" | "dark";

export interface AntigravityCursorPreferences {
  enabled: boolean;
  mode: AntigravityCursorMode;
  feel: AntigravityCursorFeel;
  style: AntigravityCursorStyle;
  color: string;
  secondaryColor: string;
  ringSize: number;
  intensity: number;
  hideNativeCursor: boolean;
  enableParticles: boolean;
  enableVortex: boolean;
  enableCardLevitation: boolean;
}

export const ANTIGRAVITY_MODES: readonly AntigravityCursorMode[] = [
  "orbit",
  "repel",
  "attract",
  "minimal",
] as const;

export const ANTIGRAVITY_FEELS: readonly AntigravityCursorFeel[] = [
  "silk",
  "crisp",
  "float",
] as const;

export const ANTIGRAVITY_STYLES: readonly AntigravityCursorStyle[] = [
  "orbital",
  "reticle",
  "dot",
] as const;

export const CURSOR_COLOR_PRESETS = [
  { id: "jade", label: "苍翠（工作台默认）", color: "#16685d", secondaryColor: "#2d7d70" },
  { id: "nebula", label: "星云紫蓝", color: "#6366f1", secondaryColor: "#38bdf8" },
  { id: "aurora", label: "极光青", color: "#0891b2", secondaryColor: "#34d399" },
  { id: "amber", label: "暖琥珀", color: "#b45309", secondaryColor: "#f59e0b" },
  { id: "rose", label: "流霞绯红", color: "#be185d", secondaryColor: "#fb7185" },
  { id: "obsidian", label: "曜石流银", color: "#334155", secondaryColor: "#94a3b8" },
] as const;

export const CURSOR_PREFS_STORAGE_KEY = "ai-workbench:antigravity-cursor:v1";
export const CURSOR_PREFS_EVENT = "ai-workbench:ag-cursor-prefs";

export const DEFAULT_CURSOR_PREFS: AntigravityCursorPreferences = {
  enabled: false,
  mode: "orbit",
  feel: "silk",
  style: "orbital",
  color: "#16685d",
  secondaryColor: "#2d7d70",
  ringSize: 32,
  intensity: 1,
  hideNativeCursor: true,
  enableParticles: true,
  enableVortex: true,
  enableCardLevitation: true,
};

export function nextMode(current: AntigravityCursorMode): AntigravityCursorMode {
  const idx = ANTIGRAVITY_MODES.indexOf(current);
  return ANTIGRAVITY_MODES[(idx + 1) % ANTIGRAVITY_MODES.length];
}

export function nextFeel(current: AntigravityCursorFeel): AntigravityCursorFeel {
  const idx = ANTIGRAVITY_FEELS.indexOf(current);
  return ANTIGRAVITY_FEELS[(idx + 1) % ANTIGRAVITY_FEELS.length];
}

function isValidMode(v: unknown): v is AntigravityCursorMode {
  return typeof v === "string" && (ANTIGRAVITY_MODES as readonly string[]).includes(v);
}

function isValidFeel(v: unknown): v is AntigravityCursorFeel {
  return typeof v === "string" && (ANTIGRAVITY_FEELS as readonly string[]).includes(v);
}

function isValidStyle(v: unknown): v is AntigravityCursorStyle {
  return typeof v === "string" && (ANTIGRAVITY_STYLES as readonly string[]).includes(v);
}

function isSafeColor(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{3,8}$/.test(v.trim());
}

function sanitizeNumber(v: unknown, min: number, max: number, fallback: number, step?: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  const clamped = v < min ? min : v > max ? max : v;
  return step ? Math.round(clamped / step) * step : Math.round(clamped);
}

export function sanitizeCursorPreferences(raw: unknown): AntigravityCursorPreferences {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_CURSOR_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : DEFAULT_CURSOR_PREFS.enabled,
    mode: isValidMode(obj.mode) ? obj.mode : DEFAULT_CURSOR_PREFS.mode,
    feel: isValidFeel(obj.feel) ? obj.feel : DEFAULT_CURSOR_PREFS.feel,
    style: isValidStyle(obj.style) ? obj.style : DEFAULT_CURSOR_PREFS.style,
    color: isSafeColor(obj.color) ? obj.color.trim() : DEFAULT_CURSOR_PREFS.color,
    secondaryColor: isSafeColor(obj.secondaryColor) ? obj.secondaryColor.trim() : DEFAULT_CURSOR_PREFS.secondaryColor,
    ringSize: sanitizeNumber(obj.ringSize, 22, 46, DEFAULT_CURSOR_PREFS.ringSize),
    intensity: Number(sanitizeNumber(obj.intensity, 0.4, 1.4, DEFAULT_CURSOR_PREFS.intensity, 0.1).toFixed(1)),
    hideNativeCursor:
      typeof obj.hideNativeCursor === "boolean" ? obj.hideNativeCursor : DEFAULT_CURSOR_PREFS.hideNativeCursor,
    enableParticles:
      typeof obj.enableParticles === "boolean" ? obj.enableParticles : DEFAULT_CURSOR_PREFS.enableParticles,
    enableVortex: typeof obj.enableVortex === "boolean" ? obj.enableVortex : DEFAULT_CURSOR_PREFS.enableVortex,
    enableCardLevitation:
      typeof obj.enableCardLevitation === "boolean"
        ? obj.enableCardLevitation
        : DEFAULT_CURSOR_PREFS.enableCardLevitation,
  };
}

export function loadCursorPreferences(): AntigravityCursorPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_CURSOR_PREFS };
  try {
    const raw = window.localStorage.getItem(CURSOR_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CURSOR_PREFS };
    return sanitizeCursorPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CURSOR_PREFS };
  }
}

export function saveCursorPreferences(prefs: AntigravityCursorPreferences): void {
  if (typeof window === "undefined") return;
  const clean = sanitizeCursorPreferences(prefs);
  try {
    window.localStorage.setItem(CURSOR_PREFS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // 忽略隐私模式或配额异常
  }
  window.dispatchEvent(new CustomEvent<AntigravityCursorPreferences>(CURSOR_PREFS_EVENT, { detail: clean }));
}
