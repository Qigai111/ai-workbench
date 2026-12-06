import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeIdentity } from "@/db/identity";
import {
  deleteSurveyResponseByAdmin,
  listSurveyResponses,
  MAX_SURVEY_PER_HOUR_PER_BUCKET,
  normalizeStudentId,
  submitSurveyResponse,
  SurveyRateLimitError,
} from "@/db/survey";
import { buildSurveyCsv } from "@/lib/survey";

let tempDir = "";
const prevEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  prevEnv.AIW_DATA_DIR = process.env.AIW_DATA_DIR;
  prevEnv.AIW_MASTER_KEY = process.env.AIW_MASTER_KEY;
  tempDir = mkdtempSync(join(tmpdir(), "aiw-survey-"));
  process.env.AIW_DATA_DIR = tempDir;
  process.env.AIW_MASTER_KEY = randomBytes(32).toString("base64");
  closeIdentity();
});

afterEach(() => {
  closeIdentity();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

describe("ai survey workflow", () => {
  it("normalizes student IDs and validates required fields", () => {
    expect(normalizeStudentId("  2023ab001  ")).toBe("2023AB001");
    expect(() =>
      submitSurveyResponse({
        name: "张三",
        studentId: "12",
        monthlySpend: "31_100",
        models: ["deepseek"],
        willingToMaintain: "yes",
      }),
    ).toThrow(/学号/);
    expect(() =>
      submitSurveyResponse({
        name: "张三",
        studentId: "20230001",
        monthlySpend: "31_100",
        models: ["other"],
        otherModel: "",
        willingToMaintain: "yes",
      }),
    ).toThrow(/补充/);
  });

  it("supports creating, updating by studentId, summary aggregation, CSV export, and admin deletion", () => {
    const t1 = Date.parse("2026-12-06T07:30:00Z");
    const t2 = Date.parse("2026-12-06T07:35:00Z");

    const first = submitSurveyResponse(
      {
        name: "林同学",
        studentId: "20230001",
        monthlySpend: "31_100",
        models: ["chatgpt_codex", "deepseek"],
        willingToMaintain: "yes",
        note: "会 Next.js 和 Linux",
      },
      t1,
    );
    expect(first.updated).toBe(false);
    expect(first.item.studentId).toBe("20230001");
    expect(first.item.models).toEqual(["chatgpt_codex", "deepseek"]);

    const second = submitSurveyResponse(
      {
        name: "陈同学",
        studentId: "20230002",
        monthlySpend: "free_0",
        models: ["deepseek", "glm"],
        otherModel: "Perplexity",
        willingToMaintain: "maybe",
      },
      t1 + 60_000,
    );
    expect(second.updated).toBe(false);
    expect(second.item.models).toEqual(["deepseek", "glm", "other"]);

    const updatedFirst = submitSurveyResponse(
      {
        name: "林同学",
        studentId: " 20230001 ",
        monthlySpend: "101_200",
        models: ["chatgpt_codex", "claude"],
        willingToMaintain: "yes",
        note: "擅长前端",
      },
      t2,
    );
    expect(updatedFirst.updated).toBe(true);
    expect(updatedFirst.item.id).toBe(first.item.id);
    expect(updatedFirst.item.monthlySpend).toBe("101_200");

    const list = listSurveyResponses();
    expect(list.items).toHaveLength(2);
    expect(list.summary.total).toBe(2);
    expect(list.summary.maintainCounts).toEqual({ yes: 1, maybe: 1, no: 0 });
    expect(list.summary.spendCounts["101_200"]).toBe(1);
    expect(list.summary.spendCounts.free_0).toBe(1);

    const onlyYes = listSurveyResponses({ maintain: "yes" });
    expect(onlyYes.items).toHaveLength(1);
    expect(onlyYes.items[0]?.studentId).toBe("20230001");

    const csv = buildSurveyCsv(list.items);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("20230001");
    expect(csv).toContain("Perplexity");

    expect(deleteSurveyResponseByAdmin(second.item.id)).toBe(true);
    expect(deleteSurveyResponseByAdmin(999999)).toBe(false);
    expect(listSurveyResponses().summary.total).toBe(1);
  });

  it("enforces per-bucket hourly rate limits", () => {
    const baseMs = Date.parse("2026-12-06T08:00:00Z");
    for (let i = 0; i < MAX_SURVEY_PER_HOUR_PER_BUCKET; i++) {
      submitSurveyResponse(
        {
          name: `成员${i}`,
          studentId: `2024${String(i).padStart(4, "0")}`,
          monthlySpend: "1_30",
          models: ["gemini"],
          willingToMaintain: "no",
          rateBucket: "10.0.0.8",
        },
        baseMs + i * 1000,
      );
    }

    expect(() =>
      submitSurveyResponse(
        {
          name: "超限测试",
          studentId: "20249999",
          monthlySpend: "1_30",
          models: ["gemini"],
          willingToMaintain: "no",
          rateBucket: "10.0.0.8",
        },
        baseMs + 60_000,
      ),
    ).toThrow(SurveyRateLimitError);
  });
});
