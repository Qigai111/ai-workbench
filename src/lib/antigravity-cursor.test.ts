import { describe, expect, it } from "vitest";
import {
  clamp,
  computeBadgePosition,
  computeCardTilt,
  createSpring,
  DEFAULT_CURSOR_PREFS,
  FEEL_PRESETS,
  formatCardBadge,
  isPointerInsideViewport,
  nextFeel,
  nextMode,
  resolveRingSpring,
  sanitizeCursorPreferences,
  stepSpring,
} from "@/lib/antigravity-cursor";

describe("antigravity-cursor engine utilities", () => {
  it("clamps numeric values within bounds", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(4.5, 0, 10)).toBe(4.5);
  });

  it("converges second-order damped springs to target across all feel presets", () => {
    for (const preset of Object.values(FEEL_PRESETS)) {
      const spring = createSpring(0);
      for (let i = 0; i < 120; i++) {
        stepSpring(spring, 100, preset.posStiff, preset.posDamp, 1);
      }
      expect(Math.abs(spring.v - 100)).toBeLessThan(0.2);
      expect(Math.abs(spring.vel)).toBeLessThan(0.2);
    }
  });

  it("cycles modes and feels deterministically", () => {
    expect(nextMode("orbit")).toBe("repel");
    expect(nextMode("repel")).toBe("attract");
    expect(nextMode("attract")).toBe("minimal");
    expect(nextMode("minimal")).toBe("orbit");

    expect(nextFeel("silk")).toBe("crisp");
    expect(nextFeel("crisp")).toBe("float");
    expect(nextFeel("float")).toBe("silk");
  });

  it("defaults to opt-in disabled and sanitizes untrusted preference payloads safely", () => {
    expect(DEFAULT_CURSOR_PREFS.enabled).toBe(false);
    expect(sanitizeCursorPreferences(null)).toEqual(DEFAULT_CURSOR_PREFS);
    expect(
      sanitizeCursorPreferences({
        enabled: true,
        mode: "invalid-mode",
        feel: "crisp",
        style: "reticle",
        color: "javascript:alert(1)",
        secondaryColor: "#38bdf8",
        ringSize: 999,
        intensity: -2,
        hideNativeCursor: false,
        enableParticles: "nope",
        enableVortex: false,
        enableCardLevitation: false,
      }),
    ).toEqual({
      enabled: true,
      mode: DEFAULT_CURSOR_PREFS.mode,
      feel: "crisp",
      style: "reticle",
      color: DEFAULT_CURSOR_PREFS.color,
      secondaryColor: "#38bdf8",
      ringSize: 46,
      intensity: 0.4,
      hideNativeCursor: false,
      enableParticles: DEFAULT_CURSOR_PREFS.enableParticles,
      enableVortex: false,
      enableCardLevitation: false,
    });
  });

  it("computes restrained 4-degree micro-gravity tilt and scales wide cards down", () => {
    const corner = computeCardTilt(320, 0, 320, 200, 4);
    expect(corner.rotateX).toBe(4);
    expect(corner.rotateY).toBe(4);
    expect(corner.liftY).toBe(-2.5);

    const center = computeCardTilt(160, 100, 320, 200, 4);
    expect(Math.abs(center.rotateX)).toBe(0);
    expect(Math.abs(center.rotateY)).toBe(0);

    const wide = computeCardTilt(1040, 0, 1040, 240, 4);
    expect(Math.abs(wide.rotateX)).toBeLessThanOrEqual(2);
    expect(Math.abs(wide.rotateY)).toBeLessThanOrEqual(2);
  });

  it("formats card micro-badges cleanly within compact length", () => {
    expect(formatCardBadge("  本月用量总览（北京时间）  ")).toBe("本月用量总览");
    expect(formatCardBadge("一个非常非常非常长的卡片标题名称")).toBe("一个非常非常非常长…");
    expect(formatCardBadge("   ")).toBe("");
  });

  it("flips floating badge away from viewport top and right edges", () => {
    // Center: standard top-right offset
    expect(computeBadgePosition(400, 300, 80, 22, 1280, 800)).toEqual({ x: 416, y: 266 });
    // Near right edge: flips left of cursor
    const nearRight = computeBadgePosition(1250, 300, 80, 22, 1280, 800);
    expect(nearRight.x).toBeLessThan(1250);
    expect(nearRight.x + 80).toBeLessThanOrEqual(1272);
    // Near top edge: flips below cursor
    const nearTop = computeBadgePosition(400, 12, 80, 22, 1280, 800);
    expect(nearTop.y).toBeGreaterThan(12);
  });

  it("detects spurious in-viewport pointerleave coordinates cleanly", () => {
    expect(isPointerInsideViewport(400, 300, 1280, 800)).toBe(true);
    expect(isPointerInsideViewport(0, 300, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(1280, 300, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(400, -2, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(400, 800, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(Number.NaN, 100, 1280, 800)).toBe(false);
  });

  it("tightens spring dynamics for text beam precision without overshoot", () => {
    for (const preset of Object.values(FEEL_PRESETS)) {
      const textSpring = resolveRingSpring("text", preset);
      const snapSpring = resolveRingSpring("snap", preset);
      const defaultSpring = resolveRingSpring("default", preset);

      expect(textSpring.stiff).toBeGreaterThan(snapSpring.stiff);
      expect(textSpring.damp).toBeLessThanOrEqual(0.4);
      expect(defaultSpring).toEqual({ stiff: preset.posStiff, damp: preset.posDamp });

      // Ensure text cursor settles quickly (< 16 frames) with near-zero overshoot (< 4%)
      const s = createSpring(0);
      let maxVal = 0;
      for (let i = 0; i < 16; i++) {
        stepSpring(s, 100, textSpring.stiff, textSpring.damp, 1);
        if (s.v > maxVal) maxVal = s.v;
      }
      expect(Math.abs(s.v - 100)).toBeLessThan(1.5);
      expect(maxVal).toBeLessThan(104);
    }
  });
});
