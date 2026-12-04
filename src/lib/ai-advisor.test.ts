import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { LibraryEntry } from "@/lib/library";
import {
  ADVISOR_PLAYBOOK_COUNT,
  advisorInputSchema,
  evaluateAiRecommendation,
  PRESET_PERSONAS,
} from "@/lib/ai-advisor";

const mockEntries: LibraryEntry[] = [
  {
    id: randomUUID(),
    kind: "channel",
    title: "智谱 GLM Coding Plan 官方包月",
    task: "国内直连编程包月主力",
    body: "微信支付宝直接开通",
    url: "https://open.bigmodel.cn/",
    tags: "国内, 编程, 省钱",
    tool: "Claude Code, Cline",
    model: "GLM-4.7",
    channel: "",
    outcome: "",
    promptExample: "",
    pricing: "¥40/月起",
    region: "国内直连，微信/支付宝",
    version: "",
    license: "",
    publishedAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    author: "站长",
    editable: true,
  },
  {
    id: randomUUID(),
    kind: "skill",
    title: "PR Security Reviewer",
    task: "编程提交前自动审查安全与边界问题",
    body: "# Code Review",
    url: "",
    tags: "编程, review, claude, agent",
    tool: "Claude Code, Antigravity",
    model: "",
    channel: "",
    outcome: "",
    promptExample: "",
    pricing: "",
    region: "",
    version: "1.0.0",
    license: "MIT",
    publishedAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
    author: "站长",
    editable: true,
  },
];

describe("ai-advisor v4 20-playbook decision tree & Top-3 alternatives", () => {
  it("rejects subScenarios that do not belong to any selected goal", () => {
    expect(() =>
      advisorInputSchema.parse({
        goals: ["writing"],
        subScenarios: ["code_agent"],
        budget: "low",
        environment: "cn_direct",
      }),
    ).toThrow();
  });

  it("supports multi-goal selection, pairs complementary backup, and returns 3 distinct alternatives", () => {
    const input = advisorInputSchema.parse({
      goals: ["coding", "creative"],
      subScenarios: ["code_ide", "creative_image"],
      budget: "low",
      environment: "cn_direct",
      concerns: ["no_waste", "no_ban", "work_privacy", "stable_speed"],
    });
    const rec = evaluateAiRecommendation(input, mockEntries);
    expect(rec.primary.id).toBe("cn-coding-plan");
    expect(rec.backup.id).toBe("creative-cn-studio");
    expect(rec.backupLabel).toContain("互补搭配");
    expect(rec.alternatives).toHaveLength(3);
    expect(new Set(rec.alternatives.map((a) => a.id)).size).toBe(3);
    expect(rec.pitfalls.some((p) => p.includes("多场景"))).toBe(true);
  });

  it("enforces strict_local offline recommendation and returns local-only alternatives", () => {
    const input = advisorInputSchema.parse({
      goals: ["coding", "research"],
      subScenarios: ["code_ide", "res_papers"],
      budget: "medium",
      environment: "strict_local",
      concerns: [],
    });
    const rec = evaluateAiRecommendation(input, mockEntries);
    expect(rec.primary.id).toBe("local-ollama");
    expect(rec.alternatives.every((a) => a.id === "local-ollama" || a.id === "creative-local-comfyui")).toBe(true);
    expect(rec.buyingMatrix.find((b) => b.id === "cn_or_free")?.verdict).toBe("recommended");
    expect(rec.buyingMatrix.find((b) => b.id === "official")?.verdict).toBe("avoid");
  });

  it("exposes 20 playbooks, differentiates coding modes, and keeps all 12 presets valid", () => {
    expect(ADVISOR_PLAYBOOK_COUNT).toBe(20);
    const agentInput = advisorInputSchema.parse({
      goals: ["coding"],
      subScenarios: ["code_agent", "code_ide"],
      budget: "medium",
      environment: "proxy_cn_pay",
      concerns: ["best_model"],
    });
    const agentRec = evaluateAiRecommendation(agentInput, mockEntries);
    expect(agentRec.primary.id).toBe("coding-cli-agent");
    expect(agentRec.matchedSkills[0]?.title).toBe("PR Security Reviewer");

    expect(PRESET_PERSONAS.length).toBe(12);
    for (const preset of PRESET_PERSONAS) {
      const parsed = advisorInputSchema.parse(preset.input);
      const rec = evaluateAiRecommendation(parsed, mockEntries);
      expect(rec.primary.title).toBeTruthy();
      expect(rec.alternatives.length).toBeGreaterThanOrEqual(2);
      expect(rec.buyingMatrix).toHaveLength(3);
    }
  });
});
