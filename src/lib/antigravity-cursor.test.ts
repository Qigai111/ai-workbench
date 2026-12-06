import { describe, expect, it } from "vitest";
import {
  clamp,
  createSpring,
  DEFAULT_CURSOR_PREFS,
  FEEL_PRESETS,
  isPointerInsideViewport,
  nextFeel,
  nextMode,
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
    });
  });

  it("detects spurious in-viewport pointerleave coordinates cleanly", () => {
    expect(isPointerInsideViewport(400, 300, 1280, 800)).toBe(true);
    expect(isPointerInsideViewport(0, 300, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(1280, 300, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(400, -2, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(400, 800, 1280, 800)).toBe(false);
    expect(isPointerInsideViewport(Number.NaN, 100, 1280, 800)).toBe(false);
  });
});
