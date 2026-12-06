export const SURVEY_OPEN = false;

export const SURVEY_MONTHLY_SPENDS = [
  "free_0",
  "1_30",
  "31_100",
  "101_200",
  "201_500",
  "500_plus",
] as const;

export type SurveyMonthlySpend = (typeof SURVEY_MONTHLY_SPENDS)[number];

export const SURVEY_MONTHLY_SPEND_META: Record<
  SurveyMonthlySpend,
  { label: string; shortLabel: string; hint: string }
> = {
  free_0: { label: "0 元（仅用免费版）", shortLabel: "0 元", hint: "免费额度 / 开源" },
  "1_30": { label: "1 - 30 元 / 月", shortLabel: "1-30 元", hint: "轻量按量 / 拼车" },
  "31_100": { label: "31 - 100 元 / 月", shortLabel: "31-100 元", hint: "单个基础套餐" },
  "101_200": { label: "101 - 200 元 / 月", shortLabel: "101-200 元", hint: "常规 Plus / Pro" },
  "201_500": { label: "201 - 500 元 / 月", shortLabel: "201-500 元", hint: "多平台主力使用" },
  "500_plus": { label: "500 元以上 / 月", shortLabel: "500 元+", hint: "重度开发 / 高阶套餐" },
};

export const SURVEY_MODEL_KEYS = [
  "chatgpt_codex",
  "claude",
  "gemini",
  "deepseek",
  "glm",
  "qwen",
  "kimi",
  "doubao",
  "ai_ide",
  "local_oss",
  "other",
] as const;

export type SurveyModelKey = (typeof SURVEY_MODEL_KEYS)[number];

export const SURVEY_MODEL_META: Record<SurveyModelKey, { label: string }> = {
  chatgpt_codex: { label: "ChatGPT / Codex" },
  claude: { label: "Claude" },
  gemini: { label: "Gemini" },
  deepseek: { label: "DeepSeek" },
  glm: { label: "智谱 GLM" },
  qwen: { label: "通义千问 Qwen" },
  kimi: { label: "Kimi" },
  doubao: { label: "豆包" },
  ai_ide: { label: "Cursor / Trae 等 AI IDE" },
  local_oss: { label: "本地开源模型" },
  other: { label: "其他" },
};

export const SURVEY_MAINTAIN_OPTIONS = ["yes", "maybe", "no"] as const;

export type SurveyMaintainOption = (typeof SURVEY_MAINTAIN_OPTIONS)[number];

export const SURVEY_MAINTAIN_META: Record<
  SurveyMaintainOption,
  { label: string; shortLabel: string; description: string; tone: "cyan" | "amber" | "" }
> = {
  yes: {
    label: "愿意参与开发或运维",
    shortLabel: "愿意维护",
    description: "可以一起写代码、修 Bug、做页面或维护部署脚本",
    tone: "cyan",
  },
  maybe: {
    label: "可以帮忙测试、提建议或整理内容",
    shortLabel: "可协助共建",
    description: "轻量参与：体验新功能、反馈问题或补充 AI 技巧资讯",
    tone: "amber",
  },
  no: {
    label: "暂不参与，只作为日常用户使用",
    shortLabel: "仅日常使用",
    description: "没关系，正常使用工作台即可，随时欢迎提建议",
    tone: "",
  },
};

export interface SurveyRecord {
  id: number;
  studentId: string;
  name: string;
  monthlySpend: SurveyMonthlySpend;
  models: SurveyModelKey[];
  otherModel: string;
  willingToMaintain: SurveyMaintainOption;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface SurveySummary {
  total: number;
  maintainCounts: Record<SurveyMaintainOption, number>;
  spendCounts: Record<SurveyMonthlySpend, number>;
  modelCounts: Array<{ key: SurveyModelKey; label: string; count: number }>;
}

export interface SurveyListResponse {
  items: SurveyRecord[];
  summary: SurveySummary;
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatSurveyModelsLabel(models: readonly SurveyModelKey[], otherModel: string): string {
  const names = models
    .filter((key) => key !== "other" || !otherModel.trim())
    .map((key) => SURVEY_MODEL_META[key]?.label ?? key);
  if (otherModel.trim()) {
    names.push(`其他(${otherModel.trim()})`);
  }
  return names.join(" / ");
}

export function buildSurveyCsv(items: readonly SurveyRecord[]): string {
  const header = [
    "编号",
    "姓名",
    "学号",
    "每月 AI 花销",
    "常用模型",
    "其他模型补充",
    "是否愿意维护网站",
    "补充说明",
    "首次提交时间",
    "最后更新时间",
  ];
  const rows = items.map((item) => [
    String(item.id),
    item.name,
    item.studentId,
    SURVEY_MONTHLY_SPEND_META[item.monthlySpend]?.label ?? item.monthlySpend,
    formatSurveyModelsLabel(item.models, ""),
    item.otherModel,
    SURVEY_MAINTAIN_META[item.willingToMaintain]?.label ?? item.willingToMaintain,
    item.note,
    item.createdAt,
    item.updatedAt,
  ]);
  const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
