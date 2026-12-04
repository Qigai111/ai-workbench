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

export interface PresetPersona {
  id: string;
  title: string;
  tag: string;
  tagline: string;
  quickStack: string;
  estimatedCost: string;
  input: Omit<AdvisorInput, "customNote" | "enhanceWithAi">;
}

export const PRESET_PERSONAS: readonly PresetPersona[] = [
  {
    id: "cn-free-starter",
    title: "零成本国内日常党",
    tag: "¥0 起步",
    tagline: "不折腾网络、不花月费，搞定写作、总结与日常问答",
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
    id: "cn-value-coder",
    title: "¥50 内高性价比程序员",
    tag: "国内直连",
    tagline: "微信支付宝直充，写代码与写文档单位产出最高",
    quickStack: "GLM Coding Plan / DeepSeek API + AI IDE / CLI",
    estimatedCost: "¥30–¥80/月",
    input: {
      goals: ["coding", "writing"],
      subScenarios: ["code_ide", "write_structured"],
      budget: "low",
      environment: "cn_direct",
      concerns: ["no_waste", "work_privacy"],
    },
  },
  {
    id: "relay-hybrid-pro",
    title: "按量中转多模型混搭党",
    tag: "绝不浪费",
    tagline: "不交固定 $20 月卡，日常用便宜模型、攻坚切 Claude / GPT",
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
    id: "cli-agent-power",
    title: "终端 Agent 全栈工程流",
    tag: "效率天花板",
    tagline: "直接接管代码库改多文件、跑单测，配合 Skill 与熟人合租",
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
    id: "research-longdoc",
    title: "长文档与科研论文党",
    tag: "百万上下文",
    tagline: "整套 PDF 文献交叉核对引用，再用推理模型复核公式逻辑",
    quickStack: "Gemini Pro / NotebookLM + DeepSeek-R1",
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
    id: "strict-local-privacy",
    title: "高度涉密离线本地党",
    tag: "数据不出内网",
    tagline: "代码与文档零外发，本机或内网显卡独立推理",
    quickStack: "Ollama + Qwen-Coder / DeepSeek 蒸馏版",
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
  requiresProxy?: boolean;
  requiresGlobalCard?: boolean;
  localOnly?: boolean;
  score: (input: AdvisorInput) => number;
}

const hasGoal = (input: AdvisorInput, goal: PrimaryGoal) => input.goals.includes(goal);
const hasSub = (input: AdvisorInput, sub: SubScenario) => input.subScenarios.includes(sub);

const playbooks: Playbook[] = [
  {
    id: "local-ollama",
    title: "本机/内网完全离线方案",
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
    localOnly: true,
    score: (input) => (input.environment === "strict_local" ? 300 : -100),
  },
  {
    id: "cn-free-daily",
    title: "国内直连零成本双主力",
    buyingWay: "官方免费层 · 零月费",
    usageMode: "DeepSeek + Kimi / 豆包 官方网页与手机 App 直接使用",
    models: ["DeepSeek-R1 / V3（逻辑与写作）", "Kimi（超长文档/PDF）", "豆包（手机语音与配图）"],
    estimatedCost: "¥0/月",
    summary: "国内直连免折腾，DeepSeek 负责写作与推理，Kimi 负责几十页长文总结，豆包负责手机端语音与轻量配图，完全零固定开销。",
    steps: [
      "电脑端常用写作、翻译、查错开 DeepSeek；几十页 PDF 或会议录音直接扔给 Kimi 提炼要点。",
      "手机端装豆包或 DeepSeek App，通勤语音输入灵感和查资料最顺手。",
      "把高频提示词和模板存进本工作台「团队空间」，复制即用，避免每次重打背景要求。",
    ],
    keywords: ["deepseek", "kimi", "豆包", "通义", "国内", "免费", "写作", "长文档"],
    coversGoals: ["writing", "daily", "research"],
    score: (input) => {
      let s = 20;
      if (input.environment === "cn_direct") s += 55;
      if (input.budget === "free") s += 55;
      if (hasGoal(input, "daily")) s += 24;
      if (hasGoal(input, "writing")) s += 24;
      if (hasSub(input, "write_long") || hasSub(input, "daily_mobile") || hasSub(input, "daily_web")) s += 16;
      if (input.concerns.includes("no_ban")) s += 14;
      if (input.concerns.includes("no_waste")) s += 12;
      if (hasSub(input, "code_agent")) s -= 28;
      return s;
    },
  },
  {
    id: "cn-coding-plan",
    title: "国内直连编程包月高性价比主力",
    buyingWay: "国产官方包月 / 官方按量 API",
    usageMode: "GLM Coding Plan 或 DeepSeek 官方 API + AI IDE（Cursor/Trae/Cline）或 CLI",
    models: ["GLM-4.7 / GLM Coding Plan", "DeepSeek-V3 / R1", "Qwen3-Coder"],
    estimatedCost: "¥30–¥80/月",
    summary: "微信/支付宝直接开通、国内低延迟且不封号，编程与结构化工作流的性价比极高，还能直接接入本工作台盯住 5h/周额度。",
    steps: [
      "在智谱开通 GLM Coding Plan（或给 DeepSeek 官方 API 充 ¥30 起步），获取兼容 Anthropic/OpenAI 协议的 Key。",
      "偏可视化就配进 Cline / Trae / Cursor 自定义模型；偏自动化直接接 Claude Code / OpenCode。",
      "把账户绑到本工作台「账户与用量」，实时看剩余额度与每日真实花销。",
    ],
    keywords: ["glm", "智谱", "deepseek", "coding", "国内", "编程", "cline", "opencode", "省钱"],
    coversGoals: ["coding", "writing"],
    score: (input) => {
      let s = 15;
      if (input.environment === "cn_direct") s += 50;
      if (input.budget === "low") s += 46;
      if (input.budget === "medium" && input.environment === "cn_direct") s += 35;
      if (hasGoal(input, "coding")) s += 44;
      if (hasSub(input, "code_ide") || hasSub(input, "code_agent")) s += 20;
      if (hasSub(input, "write_structured")) s += 12;
      if (input.concerns.includes("no_ban")) s += 14;
      if (input.concerns.includes("work_privacy")) s += 10;
      return s;
    },
  },
  {
    id: "relay-cherry",
    title: "桌面客户端 + 按量中转 API 混搭方案",
    buyingWay: "按量中转 API（用多少花多少）",
    usageMode: "Cherry Studio / Chatbox 桌面端 + 稳定中转站（常规便宜模型 + 攻坚切旗舰）",
    models: ["DeepSeek-V3（日常低价主力）", "Claude Sonnet（复杂写作/代码）", "Gemini Pro（长文/多模态）"],
    estimatedCost: "¥30–¥100/月（无固定月费）",
    summary: "最适合同时有多种需求、又怕买 $20 月卡浪费的人：一个客户端打通全球顶级模型，日常几分钱一次，攻坚随时切旗舰。",
    steps: [
      "去「资讯与渠道 → 便宜订阅渠道」挑一个团队核验过的中转站，先小额充 ¥30–50 试跑。",
      "安装 Cherry Studio，填入中转站地址和专用子 Key，平时默认低价模型、攻坚手动切 Claude/GPT。",
      "把中转站接入本工作台「账户与用量」，自动按天统计各模型真实花销，绝不花冤枉钱。",
    ],
    keywords: ["中转", "sub2api", "newapi", "oneapi", "cherry", "api", "按量", "省钱", "多模型"],
    coversGoals: ["daily", "writing", "research", "coding"],
    score: (input) => {
      let s = 24;
      if (input.environment === "proxy_cn_pay") s += 46;
      if (input.environment === "cn_direct") s += 18;
      if (input.budget === "low") s += 44;
      if (input.budget === "medium") s += 18;
      if (input.goals.length >= 2) s += 16;
      if (hasSub(input, "daily_multi") || hasSub(input, "code_qa") || hasSub(input, "write_short") || hasSub(input, "res_polish")) s += 24;
      if (input.concerns.includes("no_waste")) s += 24;
      if (input.concerns.includes("work_privacy")) s += 12;
      return s;
    },
  },
  {
    id: "coding-cli-agent",
    title: "终端 Agent 全栈工程流（含熟人合租路线）",
    buyingWay: "熟人共享额度分摊 / 中转 API / 高阶官订",
    usageMode: "Claude Code / Codex CLI / Antigravity + 团队 Skill 仓库",
    models: ["Claude Sonnet / Opus", "GPT-5 / Codex", "Gemini Pro"],
    estimatedCost: "¥80–¥220/月（熟人合租可压到 ¥60–¥120）",
    summary: "让 AI 直接读全仓库、改多文件、跑编译与单测，配合站内 Skill 仓库与「共享额度」透明分摊，重度编码效率提升最大。",
    steps: [
      "安装 Antigravity、Claude Code 或 Codex CLI，日常开发用 Sonnet/Codex，大仓库扫描配 Gemini。",
      "去「AI 发现 → Skill 仓库」下载审查、交接、排错 Skill 解压进 `~/.agents/skills/` 即装即用。",
      "如果和 2–3 位熟人合用高阶额度，在「账户与用量 → 共享额度」开启自动上报，按真实消耗公平分摊。",
    ],
    keywords: ["claude", "codex", "antigravity", "cli", "skill", "agent", "编程", "共享", "合租"],
    coversGoals: ["coding"],
    requiresProxy: true,
    score: (input) => {
      let s = 8;
      if (hasGoal(input, "coding")) s += 38;
      if (hasSub(input, "code_agent")) s += 56;
      if (input.budget === "medium") s += 28;
      if (input.budget === "high") s += 36;
      if (input.budget === "low" && input.environment === "proxy_cn_pay") s += 18;
      if (input.concerns.includes("shared_cost")) s += 25;
      if (input.concerns.includes("best_model")) s += 18;
      return s;
    },
  },
  {
    id: "ide-cursor",
    title: "AI IDE 沉浸式辅助开发方案",
    buyingWay: "IDE 官方订阅（$10–$20/月）或自接 API",
    usageMode: "Cursor / Windsurf（自带行内 Tab 补全 + 多文件 Composer Diff）",
    models: ["Claude Sonnet", "GPT-5 / GPT-4.1", "快模型负责 Tab 补全"],
    estimatedCost: "¥70–¥150/月",
    summary: "保留熟悉的编辑器操作手感，行内实时补全 + 可视化 Diff 审阅上手最快，适合每天写业务代码的开发者。",
    steps: [
      "安装 Cursor 或 Windsurf，项目根目录加上 `AGENTS.md` / `.cursorrules` 写死工程约定。",
      "简单补全和局部改写用默认快模型，复杂重构再切 Claude Sonnet，防止月内快速额度过早见底。",
      "在「订阅与账单」登记自动续费日，避免换工具后忘记取消月卡。",
    ],
    keywords: ["cursor", "windsurf", "ide", "编程", "补全", "claude"],
    coversGoals: ["coding"],
    requiresProxy: true,
    score: (input) => {
      let s = 10;
      if (hasGoal(input, "coding")) s += 38;
      if (hasSub(input, "code_ide")) s += 50;
      if (input.budget === "medium") s += 34;
      if (input.budget === "low") s += 14;
      if (input.concerns.includes("stable_speed")) s += 12;
      return s;
    },
  },
  {
    id: "research-deep",
    title: "百万上下文长文与深度科研组合",
    buyingWay: "免费高额层（AI Studio / NotebookLM）+ 推理补充",
    usageMode: "NotebookLM / Gemini Pro（整套文献溯源）+ DeepSeek-R1 / o3（逻辑复核）",
    models: ["Gemini 2.5 Pro（超长上下文）", "NotebookLM（带引用问答）", "DeepSeek-R1 / o3（推演复核）"],
    estimatedCost: "¥0–¥145/月",
    summary: "一次吞下几十篇论文或数百页规范并定位原文引用，复杂数学/实验推导再交给推理模型交叉核查，大幅压低幻觉。",
    steps: [
      "把整批 PDF 文献、手册或财报上传到 NotebookLM 或 Gemini Pro，让所有结论附带原文页码/段落依据。",
      "关键公式推导、代码验算或论点漏洞，单独切到 DeepSeek-R1 或 o3 做“找茬式”二次复核。",
      "英文润色时附上目标期刊段落样例，要求模型只改语法流畅度、不改专业术语与原意。",
    ],
    keywords: ["gemini", "notebooklm", "科研", "论文", "长文档", "deepseek", "推理"],
    coversGoals: ["research", "writing"],
    requiresProxy: true,
    score: (input) => {
      let s = 10;
      if (hasGoal(input, "research")) s += 55;
      if (hasSub(input, "res_papers") || hasSub(input, "res_reasoning") || hasSub(input, "write_long")) s += 35;
      if (input.budget === "free" || input.budget === "low") s += 26;
      if (input.budget === "medium") s += 18;
      return s;
    },
  },
  {
    id: "global-web-allround",
    title: "海外官订省心全能主力",
    buyingWay: "官网直订（$20/月）",
    usageMode: "ChatGPT Plus 或 Google AI Pro 官方网页与手机 App（一站式含语音/生图/联网）",
    models: ["GPT-5 / o3", "Gemini 2.5 Pro", "官方生图与深度研究"],
    estimatedCost: "约 ¥145/月（$20/月）",
    summary: "一个官方会员包圆日常问答、手机语音、联网调研、生图和音视频理解，最省心、零维护成本。",
    steps: [
      "用外币卡或美区苹果礼品卡直接官订：偏重写作/生图/语音选 ChatGPT Plus；偏重长文档/视频理解选 Google AI Pro。",
      "把手机 App 和电脑网页同步登录，日常碎片提问全走手机语音，复杂材料回电脑端处理。",
      "在「订阅与账单」记下续费日期，月底点一次「AI 账单体检」确认没有闲置浪费。",
    ],
    keywords: ["chatgpt", "plus", "gemini", "官订", "多模态", "生图", "写作", "苹果"],
    coversGoals: ["daily", "writing", "creative", "research"],
    requiresProxy: true,
    requiresGlobalCard: true,
    score: (input) => {
      let s = 10;
      if (input.environment === "global_card") s += 46;
      if (input.budget === "medium" || input.budget === "high") s += 32;
      if (hasGoal(input, "creative") || hasGoal(input, "daily") || hasGoal(input, "writing")) s += 26;
      if (hasSub(input, "creative_image") || hasSub(input, "creative_video") || hasSub(input, "daily_mobile")) s += 24;
      if (input.concerns.includes("stable_speed")) s += 16;
      if (input.concerns.includes("no_ban")) s += 14;
      return s;
    },
  },
  {
    id: "creative-cn-studio",
    title: "国产多模态生图与内容创作组合",
    buyingWay: "国产免费层 / 小额会员（¥30–¥70/月）",
    usageMode: "即梦 / 可灵 / 豆包生图 + DeepSeek / 通义写脚本与分镜",
    models: ["即梦 / 豆包生图（中文海报不乱码）", "可灵（视频生成）", "DeepSeek（脚本与提示词）"],
    estimatedCost: "¥0–¥68/月",
    summary: "国内直连、中文生图文字准确率高，配图海报和短视频脚本一步到位，不必折腾海外支付。",
    steps: [
      "先用 DeepSeek 把选题拆成结构化分镜和画面描述词，再去即梦或豆包出图，避免空想提示词返工。",
      "普通公众号/PPT 配图用每日免费积分就够；需要批量去水印或高清图再按月开基础会员。",
      "把出图效果稳定的风格描述词存成站内「提示词」条目，下次直接套用保持统一画风。",
    ],
    keywords: ["即梦", "可灵", "豆包", "生图", "海报", "多模态", "视频", "国内"],
    coversGoals: ["creative"],
    score: (input) => {
      let s = 5;
      if (hasGoal(input, "creative")) s += 56;
      if (input.environment === "cn_direct") s += 42;
      if (input.budget === "free" || input.budget === "low") s += 24;
      return s;
    },
  },
  {
    id: "pro-max-stack",
    title: "顶配双引擎无妥协工作流",
    buyingWay: "高阶官订（$100–$200/月）+ 专属自动化",
    usageMode: "Claude Max / ChatGPT Pro + 终端 Agent + 团队 Skill/MCP 全栈联动",
    models: ["Claude Opus / Sonnet", "GPT-5 / Codex", "Gemini 2.5 Pro"],
    estimatedCost: "¥350–¥1400/月",
    summary: "用顶级预算换高峰期零限流和最高推理上限：复杂编码与架构走 Claude/Codex 旗舰，超长上下文与多模态走 Gemini。",
    steps: [
      "主力开 Claude Max 或 ChatGPT Pro，彻底告别写到一半触发 5 小时限流的打断感。",
      "把高频工程流沉淀进「Skill 仓库」，所有电脑一键打包同步，减少重复口述规范。",
      "每月用「订阅与账单 → AI 账单体检」复盘高价套餐实际利用率，避免盲目叠卡。",
    ],
    keywords: ["claude", "max", "pro", "codex", "旗舰", "agent", "mcp", "skill"],
    coversGoals: ["coding", "research", "writing", "creative"],
    requiresProxy: true,
    requiresGlobalCard: true,
    score: (input) => {
      let s = -20;
      if (input.budget === "high") s += 75;
      if (input.environment === "global_card") s += 30;
      if (hasSub(input, "code_agent") || hasSub(input, "creative_pro") || hasSub(input, "res_reasoning")) s += 25;
      if (input.concerns.includes("best_model")) s += 24;
      if (input.concerns.includes("stable_speed")) s += 16;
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
    reasons.push(`因为你同时选了跨类用途，下方特别配了互补方案「${backup.title}」，各管一块、不用重复开多张同质月卡。`);
  } else if (input.environment === "strict_local") {
    reasons.push("你划定了「高度涉密 / 内网环境」红线：已强制过滤所有云端直连与中转方案，只保留数据不出本机的本地推理方案。");
  } else if (input.environment === "cn_direct") {
    reasons.push("你选择了「国内直连 + 微信/支付宝」：已排除需海外网络和外币卡的月卡，确保开箱稳定不折腾。");
  } else if (input.environment === "proxy_cn_pay") {
    reasons.push("你具备外网条件但不想折腾外币卡：优先考虑「按量中转 API / 熟人共享额度 / 国产兼容接口」，避开风控封号和代充坑。");
  } else {
    reasons.push(`你具备海外官订条件，结合你的月预算「${labelOfBudget(input.budget)}」给出兼顾稳定性与成本的组合。`);
  }

  if (input.concerns.includes("no_waste")) {
    reasons.push("针对你介意「买了月卡用不完浪费」：尽量避开闲置固定月费，优先按量计费或免费层组合。");
  } else if (input.concerns.includes("shared_cost")) {
    reasons.push("针对你「想和熟人合租透明分摊」：可搭配本工作台「共享额度」按实际调用自动算账，不伤感情。");
  } else if (input.concerns.includes("work_privacy")) {
    reasons.push("针对你「涉及公司代码/文档隐私」：优先推荐默认不用于训练的 API 通道或本地脱敏工作流。");
  } else {
    reasons.push(`匹配你的月预算「${labelOfBudget(input.budget)}」：这套组合预计花销 ${primary.estimatedCost}，不会超支。`);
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

  const officialRec: BuyingOptionComparison["verdict"] =
    input.environment === "global_card" && (input.budget === "medium" || input.budget === "high")
      ? (primaryId === "global-web-allround" || primaryId === "pro-max-stack" || primaryId === "ide-cursor" ? "recommended" : "alternative")
      : "avoid";

  const relayRec: BuyingOptionComparison["verdict"] =
    primaryId === "relay-cherry" || primaryId === "coding-cli-agent"
      ? "recommended"
      : "alternative";

  const cnFreeRec: BuyingOptionComparison["verdict"] =
    primaryId === "cn-free-daily" || primaryId === "cn-coding-plan" || primaryId === "creative-cn-studio" || primaryId === "research-deep"
      ? "recommended"
      : "alternative";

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
      pros: "国内直连低延迟、微信支付宝官方开票、零封号焦虑，GLM/DeepSeek 性价比极高。",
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
      if (input.environment === "strict_local") return true;
      if (pb.localOnly) return false;
      if (input.environment === "cn_direct" && pb.requiresProxy) return false;
      if (input.environment !== "global_card" && pb.requiresGlobalCard) return false;
      return true;
    })
    .map((pb) => ({ pb, score: pb.score(input) }))
    .sort((a, b) => b.score - a.score);

  const primary = eligible[0]?.pb ?? playbooks[1];
  const uncoveredGoals = input.goals.filter((g) => !primary.coversGoals.includes(g));
  const remaining = eligible.slice(1);

  let backup = remaining[0]?.pb ?? playbooks[3];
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
    : "省钱 / 备选方案";

  return {
    primary: cleanPrimary,
    backup: strip(backup),
    backupLabel,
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
    "你是 AI Workbench 的一线 AI 工具选型顾问。说话直接、克制、说人话、直接给可落地的模型+用法+买法组合，拒绝空话与营销腔。",
    "严格只输出一个 JSON 对象，不要附带任何解释或 Markdown 围栏，字段如下：",
    '{"headline":"一句话拍板结论","primaryTitle":"首选方案名称","primaryMode":"最适合的使用方式（网页/客户端/IDE/CLI/中转等）","primaryModels":["模型1","模型2"],"estimatedCost":"预估月费用","whyFit":"紧扣用户多选场景、预算、网络和痛点的匹配说明（2-3句）","actionSteps":["今天就能做的步骤1","步骤2","步骤3"],"backupTip":"针对多场景的互补搭配或省钱退路（1-2句）","pitfalls":["针对性避坑1","避坑2"],"recommendedChannels":["站内匹配渠道原名，无则空数组"],"recommendedSkills":["站内匹配Skill原名，无则空数组"]}',
    "强约束：若用户选了国内直连，绝不推荐必须翻墙才能用的海外直连官订作为首选；若选了高度涉密，必须坚持本地离线；recommendedChannels 和 recommendedSkills 只能从给定的站内清单挑选，不能编造。",
  ].join("\n");

  const userPrompt = [
    "【用户多选决策条件】",
    `- 核心用途（多选）：${input.goals.map(labelOfGoal).join("、")}`,
    `- 具体细分场景（多选）：${input.subScenarios.map(labelOfSub).join("、")}`,
    `- 月预算：${labelOfBudget(input.budget)}`,
    `- 网络、支付与隐私底线：${labelOfEnv(input.environment)}`,
    `- 最在意的痛点：${concernLabels || "无特别指定"}`,
    `- 补充需求：${input.customNote || "无"}`,
    "",
    "【规则引擎初筛参考】",
    `- 初筛首选：${baseline.primary.title}（${baseline.primary.buyingWay} · ${baseline.primary.usageMode} · ${baseline.primary.estimatedCost}）`,
    `- ${baseline.backupLabel}：${baseline.backup.title}（${baseline.backup.usageMode}）`,
    "",
    "【站内已有便宜渠道清单】",
    channelsSummary || "（暂无）",
    "",
    "【站内已有 Skill 清单】",
    skillsSummary || "（暂无）",
  ].join("\n");

  return { systemPrompt, userPrompt };
}
