import { z } from "zod";
import type { LibraryEntry } from "@/lib/library";

export const PRIMARY_GOALS = [
  { id: "coding", label: "写代码开发", desc: "业务开发、改 Bug、代码审查、自动化脚本", badge: "最常见" },
  { id: "writing", label: "办公写作与文档", desc: "周报、方案、会议纪要、PDF/财报整理", badge: "效率主力" },
  { id: "research", label: "科研与深度分析", desc: "读论文、技术规范、数学/逻辑推导与综述", badge: "长文推理" },
  { id: "daily", label: "日常问答与学习", desc: "查资料、翻译、学新技能、随时随地提问", badge: "轻度高频" },
  { id: "creative", label: "图片与多模态创作", desc: "配图海报、视觉精修、视频脚本与音视频理解", badge: "视觉内容" },
] as const;

export type PrimaryGoal = typeof PRIMARY_GOALS[number]["id"];

export interface SubScenarioOption {
  id: SubScenario;
  label: string;
  desc: string;
}

export const SUB_SCENARIO_IDS = [
  "code_qa",
  "code_ide",
  "code_agent",
  "write_short",
  "write_long",
  "write_structured",
  "res_papers",
  "res_reasoning",
  "res_polish",
  "daily_mobile",
  "daily_web",
  "daily_multi",
  "creative_image",
  "creative_pro",
  "creative_video",
] as const;

export type SubScenario = typeof SUB_SCENARIO_IDS[number];

export const SUB_SCENARIO_PROMPT: Record<PrimaryGoal, { title: string; hint: string; options: readonly SubScenarioOption[] }> = {
  coding: {
    title: "写代码开发 · 你平时怎么用？",
    hint: "可多选，决定推荐网页问答、AI IDE 还是终端 Agent",
    options: [
      { id: "code_qa", label: "偶尔贴报错 / 写小脚本", desc: "不需要改整个项目，能快速查 Bug、解释代码就行" },
      { id: "code_ide", label: "在 IDE 里边写边补全改代码", desc: "习惯可视化界面，需要行内 Tab 补全和局部 Diff 审阅" },
      { id: "code_agent", label: "让 Agent 接管整个仓库干活", desc: "终端 CLI / Skill / MCP 自动化，读多文件、改代码、跑测试一条龙" },
    ],
  },
  writing: {
    title: "办公写作与文档 · 处理哪类材料？",
    hint: "可多选，短文案与几十页长文档适合不同模型",
    options: [
      { id: "write_short", label: "短文案、周报、方案与润色", desc: "看重文风自然、中文表达地道，不要浓重 AI 味" },
      { id: "write_long", label: "几十页 PDF、会议录音与财报", desc: "经常一次扔进很长材料，要求总结精准、能核对出处" },
      { id: "write_structured", label: "高频表格、SOP 与模板批处理", desc: "希望把固定格式沉淀成模板或 Skill，反复稳定产出" },
    ],
  },
  research: {
    title: "科研与深度分析 · 最看重哪一环？",
    hint: "可多选，长上下文检索与强逻辑推理各有王者",
    options: [
      { id: "res_papers", label: "一次喂进多篇论文/规范做检索", desc: "看重百万级上下文和带引用的溯源问答，降低胡编" },
      { id: "res_reasoning", label: "数学推导、实验设计与复杂排错", desc: "需要深度思考链（Reasoning）做严密推演与交叉验算" },
      { id: "res_polish", label: "英文学术润色、翻译与文献综述", desc: "看重地道学术措辞、逻辑连贯且不歪曲原意" },
    ],
  },
  daily: {
    title: "日常问答与学习 · 最常在哪用？",
    hint: "可多选，选顺手的入口比追最贵模型更重要",
    options: [
      { id: "daily_mobile", label: "手机随时语音 / 拍照提问", desc: "通勤、生活或临时查资料，要求打开即用、延迟低" },
      { id: "daily_web", label: "电脑浏览器查资料与学习", desc: "写笔记、学新知识、查外文资料，看重联网检索准确" },
      { id: "daily_multi", label: "想在一个桌面端自由切换多家模型", desc: "不想切四五个网页，想用同一客户端按问题选模型" },
    ],
  },
  creative: {
    title: "图片与多模态创作 · 创作哪类内容？",
    hint: "可多选，日常配图与专业生产线成本差距较大",
    options: [
      { id: "creative_image", label: "文章配图、PPT 插画与日常海报", desc: "中文提示词好出图、字不乱码、上手简单" },
      { id: "creative_pro", label: "风格统一的角色/商拍精修流", desc: "需要控制构图、局部重绘与稳定画风" },
      { id: "creative_video", label: "视频脚本、分镜与音视频理解", desc: "直接把视频或音频丢给 AI 拆镜头、写口播与字幕" },
    ],
  },
};

export const SUB_SCENARIO_OWNER: Record<SubScenario, PrimaryGoal> = Object.fromEntries(
  (Object.entries(SUB_SCENARIO_PROMPT) as [PrimaryGoal, { options: readonly SubScenarioOption[] }][])
    .flatMap(([goal, cfg]) => cfg.options.map((opt) => [opt.id, goal])),
) as Record<SubScenario, PrimaryGoal>;

export const ADVISOR_BUDGETS = [
  { id: "free", label: "尽量免费（¥0）", desc: "先靠官方免费层或本地开源跑通，不花固定月费" },
  { id: "low", label: "小额高性价比（¥20–80/月）", desc: "花小钱办大事，按量充值或国产包月为主" },
  { id: "medium", label: "主力生产力（¥100–200/月）", desc: "标准官订或组合方案，省心稳定、额度宽裕" },
  { id: "high", label: "顶配无上限（¥300+/月）", desc: "直接上旗舰高阶档位，用预算换最高效率" },
] as const;

export type AdvisorBudget = typeof ADVISOR_BUDGETS[number]["id"];

export const ADVISOR_ENVIRONMENTS = [
  { id: "cn_direct", label: "国内直连 + 微信/支付宝", desc: "没有稳定外网环境，只用国内常规支付方式" },
  { id: "proxy_cn_pay", label: "有外网，但不想折腾外币卡", desc: "能访问海外工具，更偏好按量中转站、合租或代充" },
  { id: "global_card", label: "有外网 + 外币卡/美区苹果", desc: "可顺畅在官网或美区 App Store 直接订阅海外会员" },
  { id: "strict_local", label: "高度涉密 / 内网环境", desc: "代码或文档严禁发往外部云端，必须本机或内网推理" },
] as const;

export type AdvisorEnvironment = typeof ADVISOR_ENVIRONMENTS[number]["id"];

export const ADVISOR_CONCERNS = [
  { id: "no_waste", label: "怕买了月卡用不完浪费" },
  { id: "no_ban", label: "怕封号、嫌折腾环境" },
  { id: "work_privacy", label: "涉及公司代码/文档要隐私" },
  { id: "shared_cost", label: "想和熟人合租透明分摊" },
  { id: "best_model", label: "就想用当下最强旗舰模型" },
  { id: "stable_speed", label: "追求高峰期稳定不降智" },
] as const;

export type AdvisorConcern = typeof ADVISOR_CONCERNS[number]["id"];

export const advisorInputSchema = z.strictObject({
  goals: z.array(z.enum(["coding", "writing", "research", "daily", "creative"])).min(1).max(5),
  subScenarios: z.array(z.enum(SUB_SCENARIO_IDS)).min(1).max(15),
  budget: z.enum(["free", "low", "medium", "high"]),
  environment: z.enum(["cn_direct", "proxy_cn_pay", "global_card", "strict_local"]),
  concerns: z.array(z.enum(["no_waste", "no_ban", "work_privacy", "shared_cost", "best_model", "stable_speed"])).max(6).optional().default([]),
  customNote: z.string().trim().max(200).optional().default(""),
  enhanceWithAi: z.boolean().optional().default(false),
  bypassCache: z.boolean().optional().default(false),
}).refine((data) => {
  const goalSet = new Set(data.goals);
  return data.subScenarios.every((sub) => goalSet.has(SUB_SCENARIO_OWNER[sub]));
}, {
  message: "所选细分场景与已选主用途不匹配",
});

export type AdvisorInput = z.infer<typeof advisorInputSchema>;

export interface RecommendationPlan {
  id: string;
  title: string;
  buyingWay: string;
  usageMode: string;
  models: string[];
  estimatedCost: string;
  summary: string;
  steps: string[];
  keywords: string[];
}

export interface RankedPlan extends RecommendationPlan {
  roleLabel: string;
  routeTag: string;
}

export interface BuyingOptionComparison {
  id: "official" | "relay_api" | "cn_or_free";
  label: string;
  verdict: "recommended" | "alternative" | "avoid";
  verdictLabel: string;
  estimatedCost: string;
  pros: string;
  risk: string;
}

export interface MatchedLibraryItem {
  id: string;
  kind: "channel" | "skill";
  title: string;
  subtitle: string;
  pricing?: string;
  tool?: string;
  url: string;
  shareHref: string;
}

export interface DeterministicRecommendation {
  primary: RecommendationPlan;
  backup: RecommendationPlan;
  backupLabel: string;
  alternatives: RankedPlan[];
  fitReasons: string[];
  buyingMatrix: BuyingOptionComparison[];
  pitfalls: string[];
  matchedChannels: MatchedLibraryItem[];
  matchedSkills: MatchedLibraryItem[];
}

export const aiEnhancedPlanSchema = z.object({
  headline: z.string().trim().min(2).max(160),
  primaryTitle: z.string().trim().min(2).max(120),
  primaryMode: z.string().trim().min(2).max(160),
  primaryModels: z.array(z.string().trim().min(1).max(60)).min(1).max(5),
  estimatedCost: z.string().trim().min(1).max(80),
  whyFit: z.string().trim().min(5).max(500),
  actionSteps: z.array(z.string().trim().min(2).max(200)).min(2).max(5),
  backupTip: z.string().trim().min(4).max(300),
  pitfalls: z.array(z.string().trim().min(2).max(180)).min(1).max(4),
  recommendedChannels: z.array(z.string().trim().min(1).max(120)).max(3).default([]),
  recommendedSkills: z.array(z.string().trim().min(1).max(120)).max(3).default([]),
});

export type AiEnhancedPlan = z.infer<typeof aiEnhancedPlanSchema>;

function clampString(value: unknown, maxLen: number, fallback = ""): string {
  const raw = typeof value === "string"
    ? value
    : typeof value === "number"
      ? String(value)
      : "";
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback.slice(0, maxLen);
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxLen - 1)).trim()}…`;
}

function coerceStringList(value: unknown, itemMaxLen: number, maxItems: number): string[] {
  const items: string[] = [];
  const pushOne = (text: string) => {
    const cleaned = text.replace(/^\s*(?:\d+[.、)\]]|[-•*])\s*/, "").replace(/\s+/g, " ").trim();
    if (!cleaned) return;
    const clamped = cleaned.length > itemMaxLen ? `${cleaned.slice(0, Math.max(1, itemMaxLen - 1)).trim()}…` : cleaned;
    if (!items.includes(clamped)) items.push(clamped);
  };

  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string") {
        pushOne(entry);
      } else if (entry && typeof entry === "object") {
        const rec = entry as Record<string, unknown>;
        const text = rec.title ?? rec.name ?? rec.step ?? rec.text ?? rec.label ?? rec.content;
        if (typeof text === "string") pushOne(text);
      }
      if (items.length >= maxItems) break;
    }
  } else if (typeof value === "string") {
    const parts = value.includes("\n")
      ? value.split(/\n+/)
      : value.split(/[、,，;；]+/);
    for (const part of parts) {
      pushOne(part);
      if (items.length >= maxItems) break;
    }
  }
  return items.slice(0, maxItems);
}

/**
 * Normalizes loosely-formatted LLM JSON outputs into the strict `aiEnhancedPlanSchema` shape
 * so minor formatting quirks (null arrays, comma-joined models, slightly verbose strings, wrapped keys)
 * never trigger false parse errors on first request.
 */
export function normalizeAiEnhancedPlan(
  raw: unknown,
  baseline: DeterministicRecommendation,
): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  let obj = raw as Record<string, unknown>;
  for (const wrapperKey of ["data", "plan", "recommendation", "result"]) {
    const inner = obj[wrapperKey];
    if (
      inner &&
      typeof inner === "object" &&
      !Array.isArray(inner) &&
      !obj.headline &&
      !obj.whyFit
    ) {
      obj = inner as Record<string, unknown>;
      break;
    }
  }

  // Must carry at least one real AI-authored field; otherwise let schema reject empty/junk JSON.
  const hasCoreContent = [obj.headline, obj.whyFit, obj.primaryTitle, obj.backupTip]
    .some((v) => typeof v === "string" && v.trim().length >= 4);
  if (!hasCoreContent) return obj;

  const primaryModels = coerceStringList(obj.primaryModels ?? obj.models, 60, 5);
  const actionSteps = coerceStringList(obj.actionSteps ?? obj.steps, 200, 5);
  const pitfalls = coerceStringList(obj.pitfalls ?? obj.warnings, 180, 4);
  const recommendedChannels = coerceStringList(obj.recommendedChannels ?? obj.channels, 120, 3);
  const recommendedSkills = coerceStringList(obj.recommendedSkills ?? obj.skills, 120, 3);

  while (actionSteps.length < 2 && baseline.primary.steps[actionSteps.length]) {
    actionSteps.push(clampString(baseline.primary.steps[actionSteps.length], 200));
  }
  if (pitfalls.length === 0 && baseline.pitfalls[0]) {
    pitfalls.push(clampString(baseline.pitfalls[0], 180));
  }

  return {
    headline: clampString(obj.headline, 160, `优先选「${baseline.primary.title}」`),
    primaryTitle: clampString(obj.primaryTitle, 120, baseline.primary.title),
    primaryMode: clampString(obj.primaryMode, 160, baseline.primary.usageMode),
    primaryModels: primaryModels.length > 0 ? primaryModels : baseline.primary.models.slice(0, 5).map((m) => clampString(m, 60)),
    estimatedCost: clampString(obj.estimatedCost, 80, baseline.primary.estimatedCost),
    whyFit: clampString(obj.whyFit, 500, baseline.primary.summary),
    actionSteps,
    backupTip: clampString(
      obj.backupTip,
      300,
      `备选可切换「${baseline.backup.title}」（${baseline.backup.estimatedCost}）。`,
    ),
    pitfalls,
    recommendedChannels,
    recommendedSkills,
  };
}

export const PRESET_CATEGORIES = [
  { id: "all", label: "全部（12）" },
  { id: "coding", label: "写代码" },
  { id: "writing", label: "办公写作" },
  { id: "research", label: "科研学习" },
  { id: "creative", label: "视觉多模态" },
  { id: "value", label: "省钱 / 合租" },
  { id: "privacy", label: "离线涉密" },
] as const;

export type PresetCategory = Exclude<typeof PRESET_CATEGORIES[number]["id"], "all">;

export interface PresetPersona {
  id: string;
  category: PresetCategory;
  title: string;
  tag: string;
  tagline: string;
  quickStack: string;
  estimatedCost: string;
  input: Omit<AdvisorInput, "customNote" | "enhanceWithAi" | "bypassCache">;
}

export const PRESET_PERSONAS: readonly PresetPersona[] = [
  {
    id: "cn-free-starter",
    category: "value",
    title: "零成本国内日常党",
    tag: "¥0 起步",
    tagline: "不折腾网络、不花月费，搞定写作、长文档与手机提问",
    quickStack: "DeepSeek + Kimi / 豆包 官方网页与 App",
    estimatedCost: "¥0/月",
    input: {
      goals: ["writing", "daily"],
      subScenarios: ["write_short", "write_long", "daily_mobile"],
      budget: "free",
      environment: "cn_direct",
      concerns: ["no_ban", "no_waste"],
    },
  },
  {
    id: "cn-trae-free-coder",
    category: "coding",
    title: "学生 / 轻量开发零月费党",
    tag: "国内免费 IDE",
    tagline: "不交 $20 月费，国内直连直接用 AI IDE 写代码、补全和修 Bug",
    quickStack: "TRAE 中国版 / 通义灵码 + DeepSeek 网页",
    estimatedCost: "¥0–¥20/月",
    input: {
      goals: ["coding", "daily"],
      subScenarios: ["code_ide", "code_qa", "daily_web"],
      budget: "free",
      environment: "cn_direct",
      concerns: ["no_waste", "no_ban"],
    },
  },
  {
    id: "cn-value-coder",
    category: "coding",
    title: "¥50 内高性价比程序员",
    tag: "国产包月主力",
    tagline: "微信支付宝直充，写代码与写文档单位产出最高、不封号",
    quickStack: "GLM Coding Plan / DeepSeek API + Cline / OpenCode",
    estimatedCost: "¥30–¥80/月",
    input: {
      goals: ["coding", "writing"],
      subScenarios: ["code_ide", "code_agent", "write_structured"],
      budget: "low",
      environment: "cn_direct",
      concerns: ["no_waste", "work_privacy"],
    },
  },
  {
    id: "cursor-ide-dev",
    category: "coding",
    title: "AI IDE 业务开发主力党",
    tag: "丝滑补全",
    tagline: "偏爱可视化编辑器、行内 Tab 自动补全与局部 Diff 审阅",
    quickStack: "Cursor / Windsurf + AGENTS.md 工程规范",
    estimatedCost: "¥70–¥150/月",
    input: {
      goals: ["coding"],
      subScenarios: ["code_ide"],
      budget: "medium",
      environment: "global_card",
      concerns: ["stable_speed"],
    },
  },
  {
    id: "cli-agent-power",
    category: "coding",
    title: "终端 Agent 全栈工程流",
    tag: "效率天花板",
    tagline: "让 AI 接管整个仓库改多文件、跑单测，配合 Skill 与熟人合租",
    quickStack: "Claude Code / Codex / Antigravity + Skill 仓库",
    estimatedCost: "¥80–¥200/月",
    input: {
      goals: ["coding"],
      subScenarios: ["code_agent", "code_ide"],
      budget: "medium",
      environment: "proxy_cn_pay",
      concerns: ["shared_cost", "best_model"],
    },
  },
  {
    id: "relay-hybrid-pro",
    category: "value",
    title: "按量中转多模型混搭党",
    tag: "绝不浪费",
    tagline: "不交固定 $20 月卡，日常用便宜模型、攻坚随时切 Claude / GPT",
    quickStack: "Cherry Studio + 靠谱中转站子 Key",
    estimatedCost: "¥30–¥100/月",
    input: {
      goals: ["daily", "writing"],
      subScenarios: ["daily_multi", "write_short"],
      budget: "low",
      environment: "proxy_cn_pay",
      concerns: ["no_waste", "best_model"],
    },
  },
  {
    id: "claude-writing-office",
    category: "writing",
    title: "深度公文 / 方案去 AI 味党",
    tag: "文风最自然",
    tagline: "写公众号、项目方案、汇报材料追求逻辑克制与地道表达",
    quickStack: "DeepSeek 拉提纲 + Claude Sonnet 按量精修",
    estimatedCost: "¥20–¥80/月",
    input: {
      goals: ["writing"],
      subScenarios: ["write_short", "write_structured"],
      budget: "low",
      environment: "proxy_cn_pay",
      concerns: ["no_waste", "best_model"],
    },
  },
  {
    id: "meeting-notes-worker",
    category: "writing",
    title: "高频开会与长文档办公党",
    tag: "录音转纪要",
    tagline: "每天开会、看几十页 PDF / 财报，要求自动提炼行动项与出处",
    quickStack: "通义听悟 / 飞书妙记 + Kimi 长文档 + 模板 Skill",
    estimatedCost: "¥0–¥40/月",
    input: {
      goals: ["writing"],
      subScenarios: ["write_long", "write_structured"],
      budget: "free",
      environment: "cn_direct",
      concerns: ["no_ban", "work_privacy"],
    },
  },
  {
    id: "research-longdoc",
    category: "research",
    title: "长文档与科研论文党",
    tag: "百万上下文",
    tagline: "整套 PDF 文献交叉核对引用，再用强推理模型复核公式逻辑",
    quickStack: "NotebookLM / Gemini Pro + DeepSeek-R1 / o3",
    estimatedCost: "¥0–¥145/月",
    input: {
      goals: ["research", "writing"],
      subScenarios: ["res_papers", "res_reasoning", "write_long"],
      budget: "low",
      environment: "proxy_cn_pay",
      concerns: ["no_waste", "stable_speed"],
    },
  },
  {
    id: "cn-study-exam",
    category: "research",
    title: "考研 / 考公 / 外语学习党",
    tag: "国内直连学习",
    tagline: "拆解真题错题、批改中英文作文、通勤手机语音练口语",
    quickStack: "DeepSeek-R1（讲题推导）+ 豆包语音 + Kimi 整理资料",
    estimatedCost: "¥0/月",
    input: {
      goals: ["research", "daily"],
      subScenarios: ["res_reasoning", "res_polish", "daily_mobile"],
      budget: "free",
      environment: "cn_direct",
      concerns: ["no_waste", "no_ban"],
    },
  },
  {
    id: "creative-cn-creator",
    category: "creative",
    title: "自媒体图文 / 短视频创作党",
    tag: "中文生图不乱码",
    tagline: "封面海报、PPT 配图、短视频分镜脚本一套流程搞定",
    quickStack: "即梦 / 可灵 / 豆包生图 + DeepSeek 写脚本",
    estimatedCost: "¥0–¥68/月",
    input: {
      goals: ["creative", "writing"],
      subScenarios: ["creative_image", "creative_video", "write_short"],
      budget: "low",
      environment: "cn_direct",
      concerns: ["no_ban"],
    },
  },
  {
    id: "strict-local-privacy",
    category: "privacy",
    title: "高度涉密离线本地党",
    tag: "数据不出内网",
    tagline: "代码、图纸与内部文档零外发，本机或内网显卡独立推理",
    quickStack: "Ollama + Qwen3-Coder / DeepSeek 蒸馏版 + Open WebUI",
    estimatedCost: "¥0/月（吃本机显卡）",
    input: {
      goals: ["coding", "writing"],
      subScenarios: ["code_ide", "write_long"],
      budget: "free",
      environment: "strict_local",
      concerns: ["work_privacy"],
    },
  },
];

interface Playbook extends RecommendationPlan {
  coversGoals: readonly PrimaryGoal[];
  costTier: 0 | 1 | 2 | 3; // 0=free, 1=low, 2=medium, 3=high
  routeTag: string;
  requiresProxy?: boolean;
  requiresGlobalCard?: boolean;
  localOnly?: boolean;
  score: (input: AdvisorInput) => number;
}

const hasGoal = (input: AdvisorInput, goal: PrimaryGoal) => input.goals.includes(goal);
const hasSub = (input: AdvisorInput, sub: SubScenario) => input.subScenarios.includes(sub);

export const ADVISOR_PLAYBOOK_COUNT = 20;

const playbooks: Playbook[] = [
  // 1. Offline Local LLM
  {
    id: "local-ollama",
    title: "本机/内网完全离线大模型方案",
    buyingWay: "开源免费 · 本地部署",
    usageMode: "Ollama / LM Studio + Open WebUI（对话）或 Continue / Cline（IDE 插件）",
    models: ["Qwen3-Coder / Qwen2.5-Coder", "DeepSeek-R1 蒸馏版", "Gemma 3"],
    estimatedCost: "¥0/月（依赖本机显存/统一内存）",
    summary: "所有提问、代码与文档完全停留在内网设备，零数据外发风险，彻底满足涉密与合规红线。",
    steps: [
      "安装 Ollama 或 LM Studio，按显存拉取量化模型（16GB 显存优先 14B/32B Q4，24GB+ 可上更大尺寸）。",
      "日常对话装 Open WebUI；写代码在 VS Code 装 Continue / Cline 指向本机 11434 端口。",
      "把团队规范写成简短指令放进项目规则或 Skill，弥补中小参数模型的指令跟随差距。",
    ],
    keywords: ["ollama", "本地", "开源", "qwen", "deepseek", "continue", "内网"],
    coversGoals: ["coding", "writing", "research", "daily"],
    costTier: 0,
    routeTag: "全离线涉密",
    localOnly: true,
    score: (input) => (input.environment === "strict_local" ? 320 : -100),
  },
  // 2. Offline Local Creative (ComfyUI/Flux)
  {
    id: "creative-local-comfyui",
    title: "本机 ComfyUI / Flux 开源出图与隐私视觉流",
    buyingWay: "开源免费 · 本机 GPU 推理",
    usageMode: "ComfyUI + FLUX / SDXL 开源权重（可控画风、零审核、无云端上传）",
    models: ["FLUX.1 / FLUX 开源版", "ControlNet 构图控制", "本地 Ollama 扩写英文提示词"],
    estimatedCost: "¥0/月（需 12GB+ 显存）",
    summary: "适合需要绝对风格统一、批量商拍精修或素材涉密不能传云端的设计/创作者，出图完全可控且零按张计费。",
    steps: [
      "装 ComfyUI Desktop 或整合包，导入常用 FLUX 工作流，12GB 显存选 GGUF/FP8 量化权重。",
      "用本机 Ollama 跑小模型把中文构想自动转成结构化英文画面提示词，降低写 Prompt 门槛。",
      "把跑通的固定风格节点图导出 JSON 沉淀进站内「模板」，团队直接复用同一画风。",
    ],
    keywords: ["comfyui", "flux", "本地", "生图", "开源", "视觉", "隐私"],
    coversGoals: ["creative"],
    costTier: 0,
    routeTag: "本地可控出图",
    localOnly: true,
    score: (input) => (input.environment === "strict_local" && hasGoal(input, "creative") ? 340 : input.environment === "strict_local" ? 180 : -100),
  },
  // 3. CN Free Daily
  {
    id: "cn-free-daily",
    title: "国内直连零成本双主力（写作 + 日常）",
    buyingWay: "官方免费层 · 零月费",
    usageMode: "DeepSeek + Kimi / 豆包 官方网页与手机 App 直接使用",
    models: ["DeepSeek-R1 / V3（逻辑与写作）", "Kimi（超长文档/PDF）", "豆包（手机语音与配图）"],
    estimatedCost: "¥0/月",
    summary: "国内直连免折腾，DeepSeek 负责写作与推理，Kimi 负责几十页长文总结，豆包负责手机端语音与轻量配图，完全零固定开销。",
    steps: [
      "电脑端常用写作、翻译、查错开 DeepSeek；几十页 PDF 或合同长文直接扔给 Kimi 提炼要点。",
      "手机端装豆包或 DeepSeek App，通勤语音输入灵感、拍照翻译和临时查资料最顺手。",
      "把高频提示词和模板存进本工作台「团队空间」，复制即用，避免每次重打背景要求。",
    ],
    keywords: ["deepseek", "kimi", "豆包", "通义", "国内", "免费", "写作", "长文档"],
    coversGoals: ["writing", "daily", "research"],
    costTier: 0,
    routeTag: "国内零月费",
    score: (input) => {
      let s = 20;
      if (input.environment === "cn_direct") s += 55;
      if (input.budget === "free") s += 60;
      if (hasGoal(input, "daily")) s += 28;
      if (hasGoal(input, "writing")) s += 26;
      if (hasSub(input, "write_short") || hasSub(input, "daily_mobile") || hasSub(input, "daily_web")) s += 18;
      if (input.concerns.includes("no_ban")) s += 14;
      if (input.concerns.includes("no_waste")) s += 16;
      if (hasSub(input, "code_agent")) s -= 32;
      return s;
    },
  },
  // 4. CN Free AI IDE (TRAE / Lingma)
  {
    id: "cn-trae-ide",
    title: "国内直连零月费 AI IDE 编程起步方案",
    buyingWay: "国产 AI IDE 免费层 · ¥0 起步",
    usageMode: "TRAE 中国版 / 通义灵码 IDE + DeepSeek 网页查错",
    models: ["TRAE 内置免费模型池", "Qwen3-Coder / 通义灵码", "DeepSeek-V3 / R1"],
    estimatedCost: "¥0–¥20/月",
    summary: "无需外网、不用外币卡也不用先掏月费，打开国产 AI IDE 直接获得行内 Tab 补全和项目级改代码能力，非常适合学生与轻量开发。",
    steps: [
      "安装 TRAE 中国版（或在 VS Code / JetBrains 装通义灵码插件），登录即可获得免费补全与对话额度。",
      "遇到复杂架构或疑难报错，切 DeepSeek-R1 网页端先理清方案，再回到 IDE 分步落地。",
      "如果后续开发频率变高、免费额度不够用，再平滑升级到 GLM Coding Plan 或按量 API。",
    ],
    keywords: ["trae", "通义灵码", "国内", "免费", "ide", "编程", "学生"],
    coversGoals: ["coding"],
    costTier: 0,
    routeTag: "国内免费 IDE",
    score: (input) => {
      let s = 14;
      if (input.environment === "cn_direct") s += 46;
      if (input.budget === "free") s += 62;
      if (input.budget === "low") s += 18;
      if (hasGoal(input, "coding")) s += 44;
      if (hasSub(input, "code_ide") || hasSub(input, "code_qa")) s += 26;
      if (input.concerns.includes("no_waste")) s += 16;
      if (input.concerns.includes("no_ban")) s += 12;
      return s;
    },
  },
  // 5. CN Coding Plan (GLM)
  {
    id: "cn-coding-plan",
    title: "国产官方编程包月高性价比主力",
    buyingWay: "国产官方包月（微信/支付宝直开）",
    usageMode: "GLM Coding Plan + Cline / OpenCode / Claude Code 兼容协议",
    models: ["GLM-4.7 / GLM Coding Plan", "GLM-4.5-Air（高速轻量）", "DeepSeek-R1（辅以排错）"],
    estimatedCost: "¥30–¥80/月",
    summary: "微信/支付宝官方直开、国内低延迟且零封号焦虑，编程额度宽裕，还能直接接入本工作台盯住 5 小时与周额度。",
    steps: [
      "在智谱官网开通 GLM Coding Plan，拿到兼容 Anthropic/OpenAI 协议的专用 API Key。",
      "偏可视化就配进 Cline / Roo Code / Cursor 自定义模型；偏自动化直接接 Claude Code / OpenCode。",
      "把 GLM 账户绑进本工作台「账户与用量」，实时看 5h/周剩余比例与 MCP 次数。",
    ],
    keywords: ["glm", "智谱", "coding", "国内", "编程", "cline", "opencode", "省钱"],
    coversGoals: ["coding", "writing"],
    costTier: 1,
    routeTag: "国产包月编码",
    score: (input) => {
      let s = 16;
      if (input.environment === "cn_direct") s += 54;
      if (input.budget === "low") s += 48;
      if (input.budget === "medium" && input.environment === "cn_direct") s += 40;
      if (hasGoal(input, "coding")) s += 46;
      if (hasSub(input, "code_ide") || hasSub(input, "code_agent")) s += 24;
      if (input.concerns.includes("no_ban")) s += 16;
      if (input.concerns.includes("work_privacy")) s += 10;
      return s;
    },
  },
  // 6. CN Ultra-low-cost Official API (DeepSeek / Qwen / MiniMax)
  {
    id: "cn-deepseek-api-code",
    title: "国产官方超低价按量 API 开发流",
    buyingWay: "国产官方按量 API（充多少用多少）",
    usageMode: "DeepSeek / 阿里云百炼 Qwen3-Coder / MiniMax 官方 API + Cline / Cherry Studio",
    models: ["DeepSeek-V3 / R1（官方直连）", "Qwen3-Coder（长代码补全）", "MiniMax M4（百万长程编码）"],
    estimatedCost: "¥10–¥40/月（无固定月费）",
    summary: "最适合写代码频率不固定、怕买包月浪费的人：国产官方 API 支持缓存命中降价，一个月重度提问也往往只要一两杯奶茶钱。",
    steps: [
      "在 DeepSeek 开放平台或阿里云百炼充 ¥20–30 起步，开启提示词缓存复用降低长仓库重复计费。",
      "写代码接进 VS Code 的 Cline / Continue 插件；日常写作与总结接进 Cherry Studio 桌面端。",
      "因为走官方 API 通道，默认隐私条款比免费网页版更清晰，适合小团队与公司项目。",
    ],
    keywords: ["deepseek", "qwen", "minimax", "api", "按量", "国内", "省钱", "编程"],
    coversGoals: ["coding", "writing", "daily"],
    costTier: 1,
    routeTag: "国产按量 API",
    score: (input) => {
      let s = 18;
      if (input.environment === "cn_direct") s += 44;
      if (input.budget === "low") s += 44;
      if (input.budget === "free") s += 14;
      if (hasGoal(input, "coding")) s += 34;
      if (hasSub(input, "code_qa") || hasSub(input, "code_ide") || hasSub(input, "daily_multi")) s += 20;
      if (input.concerns.includes("no_waste")) s += 26;
      if (input.concerns.includes("work_privacy")) s += 16;
      return s;
    },
  },
  // 7. Meeting Audio & Long Document Notes
  {
    id: "meeting-audio-notes",
    title: "会议录音转写与长文档办公效率流",
    buyingWay: "国产免费额度 + 按需轻量会员",
    usageMode: "通义听悟 / 飞书妙记（录音转文字）+ Kimi / DeepSeek（结构化纪要与 PDF 对照）",
    models: ["通义听悟 / 飞书妙记（区分发言人）", "Kimi（整本 PDF/财报检索）", "DeepSeek（提炼待办清单）"],
    estimatedCost: "¥0–¥40/月",
    summary: "专治“天天开会写纪要、读几十页标书/财报头大”的办公痛点：先精准转写说话人，再一键抽出决策项、负责人与风险点。",
    steps: [
      "开会或访谈直接用通义听悟（每月自带大量免费转写时长）或飞书妙记生成带时间戳的逐字稿。",
      "把逐字稿或几十页 PDF 丢给 Kimi / DeepSeek，套用固定 Prompt 输出「结论 / 行动项 / 待确认问题」三段式纪要。",
      "把好用的纪要模板存进站内「团队空间」，全组统一汇报口径。",
    ],
    keywords: ["会议", "录音", "听悟", "飞书", "kimi", "pdf", "长文档", "办公", "国内"],
    coversGoals: ["writing"],
    costTier: 0,
    routeTag: "会议与长文办公",
    score: (input) => {
      let s = 10;
      if (hasGoal(input, "writing")) s += 38;
      if (hasSub(input, "write_long")) s += 48;
      if (hasSub(input, "write_structured")) s += 18;
      if (input.environment === "cn_direct") s += 34;
      if (input.budget === "free" || input.budget === "low") s += 20;
      return s;
    },
  },
  // 8. Structured Office / SOP / Template Batching
  {
    id: "office-template-sop",
    title: "表格、SOP 与重复文案模板化批处理流",
    buyingWay: "国产按量 API 或现有办公套件增值",
    usageMode: "Cherry Studio 预设助手 / 站内 Skill 模板 + DeepSeek / 通义千问批处理",
    models: ["DeepSeek-V3（表格公式/SQL/结构化 JSON）", "Qwen-Plus（稳定按格式输出）", "WPS AI / 飞书多维表格（按需）"],
    estimatedCost: "¥0–¥50/月",
    summary: "把周报、需求评审表、Excel 复杂公式、测试报告等重复劳动彻底固化成标准模板，每次只粘原始素材就能稳出同格式成品。",
    steps: [
      "挑出你每周必做 3 遍以上的文档/表格任务，先让 AI 帮你把规范沉淀成一份标准 Markdown 模板。",
      "在 Cherry Studio 里为每项任务建一个专属助手（或存进本站「Skill 仓库」），锁定输出格式不跑偏。",
      "涉及复杂 Excel 透视/清洗时，让 DeepSeek 直接生成 Python Pandas 或公式脚本一次跑完。",
    ],
    keywords: ["表格", "sop", "模板", "周报", "办公", "skill", "deepseek", "国内"],
    coversGoals: ["writing", "daily"],
    costTier: 1,
    routeTag: "模板批处理",
    score: (input) => {
      let s = 8;
      if (hasGoal(input, "writing")) s += 36;
      if (hasSub(input, "write_structured")) s += 50;
      if (input.environment === "cn_direct") s += 26;
      if (input.budget === "low" || input.budget === "free") s += 20;
      if (input.concerns.includes("no_waste")) s += 12;
      return s;
    },
  },
  // 9. Claude Sonnet Relay Writing (De-AI-ify)
  {
    id: "claude-writing-relay",
    title: "Claude 按量精修 · 高质感去 AI 味写作流",
    buyingWay: "按量中转 API（用多少花多少）",
    usageMode: "DeepSeek 拉骨架 + Cherry Studio 调 Claude Sonnet 精修润色",
    models: ["Claude Sonnet（公认文风最自然）", "DeepSeek-V3（查资料与打草稿）"],
    estimatedCost: "¥20–¥80/月",
    summary: "解决普通模型写方案/文章满篇“总而言之、赋能抓手”的 AI 味难题：便宜模型整理素材，关键成品只花几毛钱交给 Claude 精修。",
    steps: [
      "在 Cherry Studio 配好中转站子 Key，同时添加 DeepSeek 与 Claude Sonnet 两个模型。",
      "先丢 1–2 篇你自己满意的历史范文给 Claude，让它模仿你的句式与克制语气改写，绝不套八股文。",
      "把中转站绑进本工作台「账户与用量」，按天看 Claude 真实开销，比盲开 $20 月卡省一半以上。",
    ],
    keywords: ["claude", "写作", "润色", "中转", "cherry", "方案", "去ai味"],
    coversGoals: ["writing"],
    costTier: 1,
    routeTag: "高质感写作",
    requiresProxy: false,
    score: (input) => {
      let s = 12;
      if (hasGoal(input, "writing")) s += 42;
      if (hasSub(input, "write_short")) s += 44;
      if (input.environment === "proxy_cn_pay") s += 36;
      if (input.environment === "global_card") s += 18;
      if (input.budget === "low" || input.budget === "medium") s += 22;
      if (input.concerns.includes("best_model")) s += 18;
      if (input.concerns.includes("no_waste")) s += 16;
      if (input.environment === "cn_direct") s -= 12;
      return s;
    },
  },
  // 10. Multi-Model Desktop Client + Relay API
  {
    id: "relay-cherry",
    title: "桌面客户端 + 按量中转 API 多模型混搭",
    buyingWay: "按量中转 API（无固定月费）",
    usageMode: "Cherry Studio / Chatbox 桌面端 + 核验中转站（日常便宜 + 攻坚旗舰）",
    models: ["DeepSeek-V3（日常低价主力）", "Claude Sonnet（复杂写作/代码）", "Gemini Pro（长文/多模态）"],
    estimatedCost: "¥30–¥100/月（用多少算多少）",
    summary: "最适合同时有多种需求、又怕买 $20 月卡浪费的人：一个客户端打通全球顶级模型，日常几分钱一次，攻坚随时切旗舰。",
    steps: [
      "去「AI 早报与渠道 → 便宜订阅渠道」挑一个团队核验过的中转站，坚持小额多次充值（¥30–50/次）。",
      "安装 Cherry Studio，填入中转站地址和专用子 Key，平时默认低价模型、遇到难题一键切 Claude/GPT。",
      "把中转站接入本工作台「账户与用量」，自动按天统计各模型真实花销，绝不花冤枉钱。",
    ],
    keywords: ["中转", "sub2api", "newapi", "oneapi", "cherry", "api", "按量", "省钱", "多模型"],
    coversGoals: ["daily", "writing", "research", "coding"],
    costTier: 1,
    routeTag: "按量多模型",
    score: (input) => {
      let s = 22;
      if (input.environment === "proxy_cn_pay") s += 48;
      if (input.environment === "cn_direct") s += 16;
      if (input.budget === "low") s += 44;
      if (input.budget === "medium") s += 20;
      if (input.goals.length >= 2) s += 18;
      if (hasSub(input, "daily_multi") || hasSub(input, "code_qa") || hasSub(input, "res_polish")) s += 26;
      if (input.concerns.includes("no_waste")) s += 24;
      if (input.concerns.includes("work_privacy")) s += 10;
      return s;
    },
  },
  // 11. Acquaintance Shared Quota Pool
  {
    id: "acquaintance-shared-pool",
    title: "2–4 人熟人合租 + 透明分摊高阶额度方案",
    buyingWay: "熟人拼车共享额度（按实耗 AA）",
    usageMode: "熟人共用 Antigravity / Codex / 高阶中转池 + 本工作台「共享额度」自动记账",
    models: ["Claude Opus / Sonnet", "GPT-5 / Codex", "Gemini Pro"],
    estimatedCost: "¥50–¥120/月（人均立省 60%+）",
    summary: "个人单买旗舰套餐太贵、买野路子拼车号又怕跑路封号？和 2–3 位信得过的同事/朋友合租，再用本站「共享额度」自动统计每人用量公平分摊。",
    steps: [
      "找 2–3 位常用场景互补的熟人（如前端+后端+科研），共同分担高阶套餐或大额中转池。",
      "在「账户与用量 → 共享额度」创建共享池，每人生成独立上报令牌，插件自动统计各自真实消耗。",
      "月底直接按工作台算出的占比透明分摊费用，既享受顶配旗舰模型，又不伤熟人感情。",
    ],
    keywords: ["共享", "合租", "分摊", "熟人", "antigravity", "codex", "省钱"],
    coversGoals: ["coding", "writing", "research", "daily"],
    costTier: 1,
    routeTag: "熟人透明合租",
    requiresProxy: true,
    score: (input) => {
      let s = 10;
      if (input.concerns.includes("shared_cost")) s += 78;
      if (input.environment === "proxy_cn_pay") s += 30;
      if (input.budget === "low" || input.budget === "medium") s += 24;
      if (hasGoal(input, "coding")) s += 18;
      if (input.concerns.includes("best_model")) s += 16;
      return s;
    },
  },
  // 12. CLI Agent Engineering Stack
  {
    id: "coding-cli-agent",
    title: "终端 Agent 全栈工程流（仓库级自动化）",
    buyingWay: "熟人共享额度 / 中转 API / 官订",
    usageMode: "Claude Code / Codex CLI / Antigravity + 站内 Skill 仓库 + MCP",
    models: ["Claude Sonnet / Opus", "GPT-5 / Codex", "Gemini Pro（大仓扫描）"],
    estimatedCost: "¥80–¥220/月（合租可压至 ¥60–¥120）",
    summary: "让 AI 直接读全仓库、改多文件、跑编译与单测，配合站内 Skill 仓库规范化工作流，重度开发效率提升最大。",
    steps: [
      "安装 Antigravity、Claude Code 或 Codex CLI，日常开发用 Sonnet/Codex，大仓库扫描配 Gemini。",
      "去「AI 发现 → Skill 仓库」一键下载打包好的审查、交接、排错 Skill 解压进 `~/.agents/skills/`。",
      "项目根目录写清 `AGENTS.md` 和测试命令，让 Agent 每次改完代码自动跑编译与单测再交付。",
    ],
    keywords: ["claude", "codex", "antigravity", "cli", "skill", "agent", "编程", "mcp"],
    coversGoals: ["coding"],
    costTier: 2,
    routeTag: "终端 Agent 工程",
    requiresProxy: true,
    score: (input) => {
      let s = 10;
      if (hasGoal(input, "coding")) s += 40;
      if (hasSub(input, "code_agent")) s += 60;
      if (input.budget === "medium") s += 30;
      if (input.budget === "high") s += 34;
      if (input.budget === "low" && input.environment === "proxy_cn_pay") s += 18;
      if (input.concerns.includes("shared_cost")) s += 20;
      if (input.concerns.includes("best_model")) s += 20;
      return s;
    },
  },
  // 13. AI IDE Cursor / Windsurf
  {
    id: "ide-cursor",
    title: "海外 AI IDE 沉浸式辅助开发方案",
    buyingWay: "IDE 官方订阅（$10–$20/月）",
    usageMode: "Cursor / Windsurf（行内 Tab 实时补全 + 多文件 Composer Diff 审阅）",
    models: ["Claude Sonnet", "GPT-5 / GPT-4.1", "专属快模型负责 Tab 补全"],
    estimatedCost: "¥70–¥150/月",
    summary: "保留熟悉的编辑器操作手感，行内实时预测补全 + 可视化 Diff 逐块点选，适合每天高强度写业务代码的开发者。",
    steps: [
      "安装 Cursor 或 Windsurf，在项目根目录加上 `AGENTS.md` / `.cursorrules` 锁定技术栈与代码风格。",
      "简单补全和局部改写用默认快模型，复杂重构再切 Claude Sonnet，防止快速额度月初就耗尽。",
      "在「订阅与账单」登记自动续费日，定期核对实际使用频率。",
    ],
    keywords: ["cursor", "windsurf", "ide", "编程", "补全", "claude"],
    coversGoals: ["coding"],
    costTier: 2,
    routeTag: "海外 AI IDE",
    requiresProxy: true,
    score: (input) => {
      let s = 10;
      if (hasGoal(input, "coding")) s += 40;
      if (hasSub(input, "code_ide")) s += 54;
      if (input.budget === "medium") s += 34;
      if (input.budget === "low") s += 12;
      if (input.environment === "global_card") s += 16;
      if (input.concerns.includes("stable_speed")) s += 14;
      return s;
    },
  },
  // 14. Long-context Academic & Literature Research
  {
    id: "research-deep",
    title: "百万上下文文献阅读与溯源科研组合",
    buyingWay: "免费高额层（NotebookLM / AI Studio）+ 推理补充",
    usageMode: "NotebookLM / Gemini Pro（整套文献溯源）+ DeepSeek-R1（逻辑复核）",
    models: ["Gemini 2.5 Pro（1M+ 超长上下文）", "NotebookLM（逐句引用原文）", "DeepSeek-R1（交叉找茬）"],
    estimatedCost: "¥0–¥145/月",
    summary: "一次吞下几十篇论文或数百页技术手册并精准标注出处页码，大幅压低文献综述阶段的胡编乱造。",
    steps: [
      "把整批 PDF 文献、行业规范或财报上传到 NotebookLM 或 Google AI Studio，强制要求每个论断附带原文引用。",
      "英文润色时附上目标期刊段落样例，要求模型只改语法地道度、严禁篡改专业术语与实验数值。",
      "免费层额度完全够绝大多数研究生/研究员日常文献阅读，不必一上来就买高价月卡。",
    ],
    keywords: ["gemini", "notebooklm", "科研", "论文", "长文档", "溯源", "免费"],
    coversGoals: ["research", "writing"],
    costTier: 0,
    routeTag: "百万长文溯源",
    requiresProxy: true,
    score: (input) => {
      let s = 10;
      if (hasGoal(input, "research")) s += 54;
      if (hasSub(input, "res_papers")) s += 50;
      if (hasSub(input, "write_long") || hasSub(input, "res_polish")) s += 24;
      if (input.budget === "free" || input.budget === "low") s += 28;
      if (input.budget === "medium") s += 16;
      return s;
    },
  },
  // 15. Hard Reasoning Cross-Check (Math / Algorithm / Debug)
  {
    id: "reasoning-cross-check",
    title: "强推理模型双核交叉验算方案（数学/算法/架构）",
    buyingWay: "DeepSeek-R1 免费/按量 + o3 / Claude Thinking 按需调用",
    usageMode: "DeepSeek-R1 推演主链 + o3 / Claude Thinking 扮演“审稿人”独立复核",
    models: ["DeepSeek-R1（开源强推理）", "OpenAI o3 / GPT-5 Thinking", "Claude Thinking"],
    estimatedCost: "¥0–¥90/月（按题调用）",
    summary: "专治复杂数学推导、实验设计、硬件电路/协议疑难排错：单模型容易一本正经算错，两家强推理模型互审准确率暴涨。",
    steps: [
      "先让 DeepSeek-R1 给出完整推导过程与边界假设（国内免费网页或极低价 API 即可）。",
      "把推导过程贴给第二个推理模型（o3 或 Claude Thinking），提示词写明“请逐行找逻辑漏洞与反例”。",
      "需要写验证脚本时直接生成 Python / MATLAB 数值验证代码跑实测，不盲信纯文本推演。",
    ],
    keywords: ["推理", "deepseek", "o3", "数学", "科研", "算法", "排错"],
    coversGoals: ["research", "coding"],
    costTier: 1,
    routeTag: "双核推理验算",
    score: (input) => {
      let s = 8;
      if (hasGoal(input, "research")) s += 44;
      if (hasSub(input, "res_reasoning")) s += 54;
      if (hasSub(input, "code_qa")) s += 14;
      if (input.budget === "low" || input.budget === "free") s += 20;
      if (input.concerns.includes("best_model")) s += 18;
      return s;
    },
  },
  // 16. CN Exam / Study / Language Coach
  {
    id: "cn-study-coach",
    title: "国内直连考研 / 考公 / 外语学习伴侣",
    buyingWay: "官方免费层 · 零月费",
    usageMode: "DeepSeek-R1（真题讲透）+ 豆包语音（口语陪练）+ Kimi（整理复习提纲）",
    models: ["DeepSeek-R1（拆解解题步骤）", "豆包实时语音（英语口语/面试模拟）", "Kimi（整本教材划重点）"],
    estimatedCost: "¥0/月",
    summary: "专为学习备考和外语提升打造：零门槛国内直连、完全免费，既能讲透难题也能随时开口练对话，把手机变成随身私教。",
    steps: [
      "拍错题或粘真题给 DeepSeek-R1，要求它“先讲考点、再给易错陷阱、最后出 2 道同类变式题”。",
      "通勤或散步开豆包语音模式，设定“雅思口语考官”或“技术面试官”角色做限时追问。",
      "把整套复习讲义 PDF 扔给 Kimi 生成思维导图大纲和自测问答卡片。",
    ],
    keywords: ["学习", "考研", "英语", "口语", "豆包", "deepseek", "免费", "国内"],
    coversGoals: ["daily", "research"],
    costTier: 0,
    routeTag: "免费随身私教",
    score: (input) => {
      let s = 8;
      if (input.environment === "cn_direct") s += 40;
      if (input.budget === "free") s += 44;
      if (hasGoal(input, "daily")) s += 32;
      if (hasGoal(input, "research")) s += 26;
      if (hasSub(input, "daily_mobile") || hasSub(input, "daily_web") || hasSub(input, "res_polish")) s += 24;
      return s;
    },
  },
  // 17. CN Multimodal & Short Video Studio
  {
    id: "creative-cn-studio",
    title: "国产多模态生图与短视频创作流水线",
    buyingWay: "国产免费每日积分 / 小额会员（¥30–¥70/月）",
    usageMode: "DeepSeek 拆脚本与画面词 + 即梦 / 豆包生图 + 可灵视频生成",
    models: ["即梦 / 豆包生图（中文海报字不乱码）", "可灵（图生视频）", "DeepSeek（脚本分镜）"],
    estimatedCost: "¥0–¥68/月",
    summary: "国内直连、中文海报排版和汉字渲染准确率极高，公众号配图、PPT 插画和短视频分镜一套流程搞定，不用折腾海外支付。",
    steps: [
      "先用 DeepSeek 把选题拆成分镜脚本和画面光影描述词，再去即梦或豆包出图，减少盲抽废图。",
      "日常配图靠每日免费积分就够；需要批量无水印高清图或视频生成再按月开基础会员。",
      "把出图效果稳定的风格词沉淀进本站「团队空间 → 提示词」，下次直接套用保持统一视觉调性。",
    ],
    keywords: ["即梦", "可灵", "豆包", "生图", "海报", "多模态", "视频", "国内"],
    coversGoals: ["creative"],
    costTier: 1,
    routeTag: "国产视觉创作",
    score: (input) => {
      let s = 6;
      if (hasGoal(input, "creative")) s += 58;
      if (hasSub(input, "creative_image") || hasSub(input, "creative_video")) s += 24;
      if (input.environment === "cn_direct") s += 46;
      if (input.budget === "free" || input.budget === "low") s += 26;
      return s;
    },
  },
  // 18. Global Pro Creative & Video Understanding
  {
    id: "creative-global-pro",
    title: "海外旗舰设计、商拍与音视频多模态流",
    buyingWay: "海外官订组合（$10–$30/月）",
    usageMode: "ChatGPT 4o 生图 / Midjourney + Gemini Pro（直接看懂长视频/音频拆镜头）",
    models: ["GPT-4o / FLUX 商业精修", "Midjourney（顶级审美画风）", "Gemini 2.5 Pro（原生视频/音频理解）"],
    estimatedCost: "¥70–¥220/月",
    summary: "面向对画质审美、角色一致性和视频素材深度理解要求高的专业创作者：Gemini 直接吞视频拆拉片，Midjourney/4o 负责高质感成片。",
    steps: [
      "直接把参考视频或播客上传给 Gemini Pro，让它按时间轴拆解镜头语言、节奏与口播脚本。",
      "需要商业海报或精准改局部用 ChatGPT 4o 原生图像；需要艺术质感与固定风格参考用 Midjourney `--sref`。",
      "按项目周期灵活开关月卡，项目空窗期在「订阅与账单」提醒自己及时停续。",
    ],
    keywords: ["midjourney", "gemini", "chatgpt", "生图", "视频", "多模态", "设计"],
    coversGoals: ["creative"],
    costTier: 2,
    routeTag: "海外高质感创作",
    requiresProxy: true,
    score: (input) => {
      let s = 4;
      if (hasGoal(input, "creative")) s += 56;
      if (hasSub(input, "creative_pro") || hasSub(input, "creative_video")) s += 40;
      if (input.environment === "global_card") s += 30;
      if (input.environment === "proxy_cn_pay") s += 14;
      if (input.budget === "medium" || input.budget === "high") s += 28;
      return s;
    },
  },
  // 19. Global Official All-Round Subscription
  {
    id: "global-web-allround",
    title: "海外官网直订省心全能主力（三选一指南）",
    buyingWay: "官网直订（$20/月）",
    usageMode: "ChatGPT Plus / Google AI Pro / Claude Pro 官方网页与手机 App",
    models: ["GPT-5 / o3（全能+语音+生图）", "Gemini 2.5 Pro（长文+视频+云盘）", "Claude Sonnet（写作+代码）"],
    estimatedCost: "约 ¥145/月（$20/月）",
    summary: "只订 1 个最省心的官方主力会员：偏综合日常/语音/生图选 ChatGPT Plus；偏长文档/视频/Google 生态选 Google AI Pro；偏精修写作/编码选 Claude Pro。",
    steps: [
      "用外币卡或美区苹果礼品卡直接在官方渠道订阅，避开一切第三方代充与低价共享号风控。",
      "坚持“只保留 1 张 $20 主力月卡”，其余辅助场景用国产免费层或按量 API 补位。",
      "在「订阅与账单」记下续费日，月底跑一次「AI 账单体检」确认没有闲置浪费。",
    ],
    keywords: ["chatgpt", "plus", "gemini", "claude", "官订", "多模态", "苹果"],
    coversGoals: ["daily", "writing", "creative", "research"],
    costTier: 2,
    routeTag: "海外官订省心",
    requiresProxy: true,
    requiresGlobalCard: true,
    score: (input) => {
      let s = 12;
      if (input.environment === "global_card") s += 50;
      if (input.budget === "medium" || input.budget === "high") s += 34;
      if (hasGoal(input, "daily") || hasGoal(input, "writing") || hasGoal(input, "creative")) s += 26;
      if (hasSub(input, "daily_mobile") || hasSub(input, "daily_web") || hasSub(input, "creative_image")) s += 22;
      if (input.concerns.includes("stable_speed")) s += 18;
      if (input.concerns.includes("no_ban")) s += 16;
      return s;
    },
  },
  // 20. Pro Max Dual-Engine Stack
  {
    id: "pro-max-stack",
    title: "顶配双引擎无妥协工作流（高阶旗舰）",
    buyingWay: "高阶官订（$100–$200/月）+ 自动化",
    usageMode: "Claude Max / ChatGPT Pro + 终端 Agent + 团队 Skill/MCP 全栈联动",
    models: ["Claude Opus / Sonnet（顶配额度）", "GPT-5 / Codex / o3-pro", "Gemini 2.5 Pro"],
    estimatedCost: "¥350–¥1400/月",
    summary: "用预算换高峰期零限流和最高推理上限：复杂编码与架构走 Claude/Codex 旗舰，超长上下文与多模态走 Gemini，彻底告别写到一半被限流打断。",
    steps: [
      "主力开 Claude Max 或 ChatGPT Pro，把 5 小时限流焦虑压到最低，专心交付高价值产出。",
      "把高频工程与审查流程沉淀进站内「Skill 仓库」，多台电脑一键打包同步复用。",
      "每月在「订阅与账单」核对实际产出与花销，若某月使用率偏低及时降回标准档。",
    ],
    keywords: ["claude", "max", "pro", "codex", "旗舰", "agent", "mcp", "skill"],
    coversGoals: ["coding", "research", "writing", "creative"],
    costTier: 3,
    routeTag: "顶配无妥协",
    requiresProxy: true,
    requiresGlobalCard: true,
    score: (input) => {
      let s = -20;
      if (input.budget === "high") s += 82;
      if (input.environment === "global_card") s += 32;
      if (hasSub(input, "code_agent") || hasSub(input, "creative_pro") || hasSub(input, "res_reasoning")) s += 28;
      if (input.concerns.includes("best_model")) s += 26;
      if (input.concerns.includes("stable_speed")) s += 18;
      return s;
    },
  },
];

export function labelOfGoal(id: PrimaryGoal) {
  return PRIMARY_GOALS.find((g) => g.id === id)?.label ?? id;
}

export function labelOfSub(sub: SubScenario) {
  const goal = SUB_SCENARIO_OWNER[sub];
  return SUB_SCENARIO_PROMPT[goal].options.find((o) => o.id === sub)?.label ?? sub;
}

function labelOfBudget(id: AdvisorBudget) {
  return ADVISOR_BUDGETS.find((b) => b.id === id)?.label ?? id;
}

function labelOfEnv(id: AdvisorEnvironment) {
  return ADVISOR_ENVIRONMENTS.find((e) => e.id === id)?.label ?? id;
}

function buildFitReasons(input: AdvisorInput, primary: RecommendationPlan, backup: Playbook, isComplement: boolean): string[] {
  const reasons: string[] = [];
  const goalsText = input.goals.map(labelOfGoal).join(" + ");
  const subsText = input.subScenarios.slice(0, 3).map(labelOfSub).join("、");
  reasons.push(`覆盖你勾选的「${goalsText}」（${subsText}${input.subScenarios.length > 3 ? "等" : ""}）：首选「${primary.usageMode.split("（")[0]}」作为日常主入口。`);

  if (isComplement) {
    reasons.push(`因为你同时选了跨类用途，下方已配好互补方案「${backup.title}」，各管一块、不用重复开多张同质月卡。`);
  } else if (input.environment === "strict_local") {
    reasons.push("你划定了「高度涉密 / 内网环境」红线：已强制过滤所有云端与中转方案，只保留数据不出本机的离线方案。");
  } else if (input.environment === "cn_direct") {
    reasons.push("你选择了「国内直连 + 微信/支付宝」：已排除需海外网络与外币卡的月卡，确保开箱稳定不折腾。");
  } else if (input.environment === "proxy_cn_pay") {
    reasons.push("你具备外网条件但不想折腾外币卡：优先考虑「按量中转 API / 熟人共享额度 / 国产兼容接口」，避开风控封号和代充坑。");
  } else {
    reasons.push(`你具备海外官订条件，已结合月预算「${labelOfBudget(input.budget)}」筛出 3 条差异化路线供你横向挑选。`);
  }

  if (input.concerns.includes("no_waste")) {
    reasons.push("针对你介意「买了月卡用不完浪费」：尽量避开闲置固定月费，优先按量计费或免费层组合。");
  } else if (input.concerns.includes("shared_cost")) {
    reasons.push("针对你「想和熟人合租透明分摊」：可搭配本工作台「共享额度」按实际调用自动算账，不伤感情。");
  } else if (input.concerns.includes("work_privacy")) {
    reasons.push("针对你「涉及公司代码/文档隐私」：优先推荐默认不用于训练的 API 通道或本地脱敏工作流。");
  } else {
    reasons.push(`匹配你的月预算「${labelOfBudget(input.budget)}」：首选方案预计花销 ${primary.estimatedCost}，也可一键切换下方更省钱或进阶路线对比。`);
  }

  return reasons.slice(0, 3);
}

function buildBuyingMatrix(input: AdvisorInput, primaryId: string): BuyingOptionComparison[] {
  if (input.environment === "strict_local") {
    return [
      {
        id: "cn_or_free",
        label: "本地开源离线部署",
        verdict: "recommended",
        verdictLabel: "唯一合规推荐",
        estimatedCost: "¥0/月（依赖本机硬件）",
        pros: "数据完全不出本机/内网，无订阅续费压力，代码与涉密文档可放心喂。",
        risk: "7B–32B 本地模型综合智力弱于云端旗舰，需要较强显存或统一内存。",
      },
      {
        id: "relay_api",
        label: "第三方中转 API",
        verdict: "avoid",
        verdictLabel: "不推荐",
        estimatedCost: "¥30–¥100/月",
        pros: "可调顶级云端模型。",
        risk: "数据经过第三方云端链路，直接违背涉密/内网红线。",
      },
      {
        id: "official",
        label: "海外官网直订",
        verdict: "avoid",
        verdictLabel: "不推荐",
        estimatedCost: "¥145+/月",
        pros: "最强模型能力与生态。",
        risk: "数据离开内网，不满足涉密要求。",
      },
    ];
  }

  const officialIds = new Set(["global-web-allround", "pro-max-stack", "ide-cursor", "creative-global-pro"]);
  const relayIds = new Set(["relay-cherry", "coding-cli-agent", "claude-writing-relay", "acquaintance-shared-pool"]);
  const cnFreeIds = new Set([
    "cn-free-daily",
    "cn-trae-ide",
    "cn-coding-plan",
    "cn-deepseek-api-code",
    "meeting-audio-notes",
    "office-template-sop",
    "creative-cn-studio",
    "cn-study-coach",
    "research-deep",
    "reasoning-cross-check",
  ]);

  const officialRec: BuyingOptionComparison["verdict"] =
    input.environment === "global_card" && (input.budget === "medium" || input.budget === "high")
      ? (officialIds.has(primaryId) ? "recommended" : "alternative")
      : "avoid";

  const relayRec: BuyingOptionComparison["verdict"] = relayIds.has(primaryId) ? "recommended" : "alternative";
  const cnFreeRec: BuyingOptionComparison["verdict"] = cnFreeIds.has(primaryId) ? "recommended" : "alternative";

  const verdictText = (v: BuyingOptionComparison["verdict"]) =>
    v === "recommended" ? "最适合你" : v === "alternative" ? "可作备选" : "不建议优先";

  return [
    {
      id: "official",
      label: "海外官网直订（Plus / Pro / IDE）",
      verdict: officialRec,
      verdictLabel: verdictText(officialRec),
      estimatedCost: input.budget === "high" ? "¥350–¥1400/月" : "约 ¥145/月（$20）",
      pros: "最稳、功能最全（语音/联网/生图/高阶推理），极少抽风。",
      risk: input.environment === "cn_direct"
        ? "需海外网络与外币卡，国内直连用不了且代充容易风控封号。"
        : input.environment === "proxy_cn_pay"
          ? "没有外币卡走野路子代充/成品号封号率高；低频使用时每月固定 $20 易浪费。"
          : "同时订两三个会员容易闲置重叠，记得定期用工作台账单复盘。",
    },
    {
      id: "relay_api",
      label: "按量中转 API / 熟人合租",
      verdict: relayRec,
      verdictLabel: verdictText(relayRec),
      estimatedCost: "¥30–¥100/月（用多少算多少）",
      pros: "微信支付宝友好、无固定月费浪费，一个客户端随时切 Claude / GPT / DeepSeek。",
      risk: "须选团队核验过的站点并坚持小额多次充值（¥30–50/次），防止跑路或虚标倍率。",
    },
    {
      id: "cn_or_free",
      label: "国产官方套餐 / 官方免费层",
      verdict: cnFreeRec,
      verdictLabel: verdictText(cnFreeRec),
      estimatedCost: input.budget === "free" ? "¥0/月" : "¥0–¥80/月",
      pros: "国内直连低延迟、微信支付宝官方开票、零封号焦虑，GLM/DeepSeek/TRAE 性价比极高。",
      risk: "极复杂英文项目或顶配多模态略逊于 Claude/GPT 旗舰，高峰期免费层偶有排队。",
    },
  ];
}

function buildPitfalls(input: AdvisorInput): string[] {
  const tips: string[] = [];
  if (input.environment === "cn_direct") {
    tips.push("千万别买来路不明的“低价独享海外成品号”，封号无售后；国内直连优先国产官方套餐或熟人验证的中转站。");
  }
  if (input.environment === "proxy_cn_pay") {
    tips.push("中转站充值坚持“小额多次”（单次 ¥30–50），别在单个站点沉淀大额余额，并接入工作台核对真实扣费。");
  }
  if (input.budget === "free") {
    tips.push("免费层高峰期易降级且部分服务默认拿对话改进模型，别把密钥、客户资料或未公开代码直接粘进去。");
  }
  if (input.concerns.includes("work_privacy") || input.environment === "strict_local") {
    tips.push("涉及公司代码与内部文档时，优先 API 通道或本地模型，并养成用占位符替换真实域名/密钥的习惯。");
  }
  if (input.goals.length >= 2) {
    tips.push("多场景用户最容易踩的坑是“给每个场景各买一个 $20 月卡”——优先用 1 个主力 + 免费层/按量 API 补齐其余场景。");
  }
  if (tips.length < 2) {
    tips.push("最常见的花冤枉钱不是选错模型，而是同时续费 2–3 个同质化会员却只常用 1 个——先记账 1 个月再决定留谁。");
  }
  return tips.slice(0, 3);
}

function matchCatalogItems(
  input: AdvisorInput,
  plan: RecommendationPlan,
  entries: LibraryEntry[],
): { matchedChannels: MatchedLibraryItem[]; matchedSkills: MatchedLibraryItem[] } {
  const tokens = new Set<string>(plan.keywords.map((k) => k.toLowerCase()));
  if (hasGoal(input, "coding")) ["编程", "代码", "codex", "claude", "cursor", "git", "review"].forEach((t) => tokens.add(t));
  if (hasGoal(input, "writing")) ["写作", "文档", "纪要", "总结"].forEach((t) => tokens.add(t));
  if (hasGoal(input, "research")) ["论文", "科研", "长文", "分析"].forEach((t) => tokens.add(t));
  if (hasGoal(input, "creative")) ["生图", "设计", "多模态", "图片"].forEach((t) => tokens.add(t));
  if (hasSub(input, "code_agent")) ["agent", "skill", "handoff", "自动化"].forEach((t) => tokens.add(t));
  if (input.environment === "cn_direct") ["国内", "直连", "微信", "支付宝", "glm", "deepseek"].forEach((t) => tokens.add(t));
  if (input.budget === "low" || input.budget === "free") ["便宜", "免费", "性价比", "中转", "省钱"].forEach((t) => tokens.add(t));

  const scoreEntry = (entry: LibraryEntry) => {
    const hay = [entry.title, entry.task, entry.tool, entry.model, entry.tags, entry.pricing, entry.region, entry.body.slice(0, 300)]
      .join(" ")
      .toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (hay.includes(token)) score += 1;
    }
    return score;
  };

  const pick = (kind: "channel" | "skill"): MatchedLibraryItem[] =>
    entries
      .filter((entry) => entry.kind === kind && Boolean(entry.publishedAt))
      .map((entry) => ({ entry, score: scoreEntry(entry) }))
      .sort((a, b) => b.score - a.score || b.entry.updatedAt.localeCompare(a.entry.updatedAt))
      .slice(0, 3)
      .map(({ entry }) => ({
        id: entry.id,
        kind,
        title: entry.title,
        subtitle: entry.task || (kind === "channel" ? entry.region || "团队收录渠道" : "团队共享 Skill"),
        pricing: kind === "channel" ? entry.pricing : undefined,
        tool: entry.tool || undefined,
        url: entry.url,
        shareHref: `/share/${entry.id}`,
      }));

  return {
    matchedChannels: pick("channel"),
    matchedSkills: pick("skill"),
  };
}

export function evaluateAiRecommendation(
  input: AdvisorInput,
  teamLibraryEntries: LibraryEntry[],
): DeterministicRecommendation {
  const eligible = playbooks
    .filter((pb) => {
      if (input.environment === "strict_local") return Boolean(pb.localOnly);
      if (pb.localOnly) return false;
      if (input.environment === "cn_direct" && pb.requiresProxy) return false;
      if (input.environment !== "global_card" && pb.requiresGlobalCard) return false;
      return true;
    })
    .map((pb) => ({ pb, score: pb.score(input) }))
    .sort((a, b) => b.score - a.score);

  const primary = eligible[0]?.pb ?? playbooks[2];
  const uncoveredGoals = input.goals.filter((g) => !primary.coversGoals.includes(g));
  const remaining = eligible.slice(1);

  let backup = remaining[0]?.pb ?? playbooks[9];
  let isComplement = false;
  if (uncoveredGoals.length > 0 && remaining.length > 0) {
    const complementSorted = [...remaining].sort((a, b) => {
      const aCov = uncoveredGoals.filter((g) => a.pb.coversGoals.includes(g)).length;
      const bCov = uncoveredGoals.filter((g) => b.pb.coversGoals.includes(g)).length;
      return bCov - aCov || b.score - a.score;
    });
    const bestCov = uncoveredGoals.filter((g) => complementSorted[0].pb.coversGoals.includes(g)).length;
    if (bestCov > 0) {
      backup = complementSorted[0].pb;
      isComplement = true;
    }
  }

  // Pick a 3rd distinct option: prefer a cheaper or higher-ceiling distinct route for side-by-side comparison.
  const restAfterTwo = remaining.filter((item) => item.pb.id !== backup.id);
  let third: Playbook | null = null;
  let thirdRole = "差异化备选";
  if (restAfterTwo.length > 0) {
    const cheaper = restAfterTwo.find((item) => item.pb.costTier < primary.costTier);
    const higher = restAfterTwo.find((item) => item.pb.costTier > primary.costTier);
    if (cheaper && primary.costTier >= 1) {
      third = cheaper.pb;
      thirdRole = "更省钱路线";
    } else if (higher) {
      third = higher.pb;
      thirdRole = "进阶上限路线";
    } else {
      third = restAfterTwo[0].pb;
      thirdRole = "同档位备选";
    }
  }

  const { matchedChannels, matchedSkills } = matchCatalogItems(input, primary, teamLibraryEntries);

  const strip = ({ id, title, buyingWay, usageMode, models, estimatedCost, summary, steps, keywords }: Playbook): RecommendationPlan => ({
    id,
    title,
    buyingWay,
    usageMode,
    models,
    estimatedCost,
    summary,
    steps,
    keywords,
  });

  const cleanPrimary = strip(primary);
  const backupLabel = isComplement
    ? `互补搭配（补齐 ${uncoveredGoals.map(labelOfGoal).join(" / ")}）`
    : backup.costTier < primary.costTier
      ? "更省钱备选"
      : "次选 / 替代方案";

  const alternatives: RankedPlan[] = [
    { ...cleanPrimary, roleLabel: "首选推荐", routeTag: primary.routeTag },
  ];
  if (backup && backup.id !== primary.id) {
    alternatives.push({
      ...strip(backup),
      roleLabel: isComplement ? "跨场景互补" : backup.costTier < primary.costTier ? "省钱备选" : "次选方案",
      routeTag: backup.routeTag,
    });
  }
  if (third && !alternatives.some((item) => item.id === third.id)) {
    alternatives.push({
      ...strip(third),
      roleLabel: thirdRole,
      routeTag: third.routeTag,
    });
  }

  return {
    primary: cleanPrimary,
    backup: strip(backup),
    backupLabel,
    alternatives,
    fitReasons: buildFitReasons(input, cleanPrimary, backup, isComplement),
    buyingMatrix: buildBuyingMatrix(input, primary.id),
    pitfalls: buildPitfalls(input),
    matchedChannels,
    matchedSkills,
  };
}

export function buildAdvisorAiPrompts(
  input: AdvisorInput,
  baseline: DeterministicRecommendation,
  teamLibraryEntries: LibraryEntry[],
): { systemPrompt: string; userPrompt: string } {
  const channelsSummary = teamLibraryEntries
    .filter((e) => e.kind === "channel" && e.publishedAt)
    .slice(0, 12)
    .map((e) => `- ${e.title} | 费用:${e.pricing || "未知"} | 条件:${e.region || "未知"} | 任务:${e.task || ""}`)
    .join("\n");

  const skillsSummary = teamLibraryEntries
    .filter((e) => e.kind === "skill" && e.publishedAt)
    .slice(0, 12)
    .map((e) => `- ${e.title} | 工具:${e.tool || "通用"} | 用途:${e.task || ""}`)
    .join("\n");

  const concernLabels = input.concerns
    .map((id) => ADVISOR_CONCERNS.find((c) => c.id === id)?.label ?? id)
    .join("、");

  const systemPrompt = [
    "你是爱之家 AI 工作台的一线 AI 工具选型顾问。说话直接、克制、说人话、直接给可落地的模型+用法+买法组合，拒绝空话与营销腔。",
    "严格只输出一个 JSON 对象，不要附带任何解释或 Markdown 围栏，字段如下：",
    '{"headline":"一句话拍板结论","primaryTitle":"首选方案名称","primaryMode":"最适合的使用方式（网页/客户端/IDE/CLI/中转等）","primaryModels":["模型1","模型2"],"estimatedCost":"预估月费用","whyFit":"紧扣用户多选场景、预算、网络和痛点的匹配说明（2-3句）","actionSteps":["今天就能做的步骤1","步骤2","步骤3"],"backupTip":"针对多场景的互补搭配或省钱退路（1-2句）","pitfalls":["针对性避坑1","避坑2"],"recommendedChannels":["站内匹配渠道原名，无则空数组"],"recommendedSkills":["站内匹配Skill原名，无则空数组"]}',
    "强约束：若用户选了国内直连，绝不推荐必须翻墙才能用的海外直连官订作为首选；若选了高度涉密，必须坚持本地离线；recommendedChannels 和 recommendedSkills 只能从给定的站内清单挑选，不能编造。",
  ].join("\n");

  const candidatesText = baseline.alternatives
    .map((alt, i) => `${i + 1}. [${alt.roleLabel}] ${alt.title}（${alt.buyingWay} · ${alt.usageMode} · ${alt.estimatedCost}）`)
    .join("\n");

  const userPrompt = [
    "【用户多选决策条件】",
    `- 核心用途（多选）：${input.goals.map(labelOfGoal).join("、")}`,
    `- 具体细分场景（多选）：${input.subScenarios.map(labelOfSub).join("、")}`,
    `- 月预算：${labelOfBudget(input.budget)}`,
    `- 网络、支付与隐私底线：${labelOfEnv(input.environment)}`,
    `- 最在意的痛点：${concernLabels || "无特别指定"}`,
    `- 补充需求：${input.customNote || "无"}`,
    "",
    "【规则引擎初筛 Top 候选方案】",
    candidatesText,
    "",
    "【站内已有便宜渠道清单】",
    channelsSummary || "（暂无）",
    "",
    "【站内已有 Skill 清单】",
    skillsSummary || "（暂无）",
  ].join("\n");

  return { systemPrompt, userPrompt };
}
