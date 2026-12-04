export interface SiteAiPreset {
  id: string;
  label: string;
  badge: string;
  baseUrl: string;
  model: string;
  costHint: string;
  keyGuide: string;
}

export const SITE_AI_PRESETS: readonly SiteAiPreset[] = [
  {
    id: "zhipu-flash",
    label: "智谱 GLM（免费入门）",
    badge: "零成本推荐",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4-flash",
    costHint: "官方提供免费调用层，适合零成本跑通站内 AI 选型、整理与账单体检。",
    keyGuide: "打开 open.bigmodel.cn → 控制台 → API Keys 新建密钥即可。",
  },
  {
    id: "deepseek",
    label: "DeepSeek 官方",
    badge: "中文质量高",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    costHint: "中文推理与建议质量极佳，站内小团队每天调用成本通常仅几分钱。",
    keyGuide: "打开 platform.deepseek.com → API keys 创建并充值 ¥10 即可用很久。",
  },
  {
    id: "siliconflow",
    label: "硅基流动 SiliconFlow",
    badge: "国内直连免费",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "Qwen/Qwen2.5-7B-Instruct",
    costHint: "国内直连速度快，7B/8B 开源模型提供免费额度，也可切换 Qwen2.5-72B。",
    keyGuide: "打开 cloud.siliconflow.cn → API 密钥创建 Key。",
  },
  {
    id: "dashscope",
    label: "阿里云百炼（通义千问）",
    badge: "稳定低延迟",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus",
    costHint: "国内企业级稳定性，新用户自带免费百万 Token 体验额度。",
    keyGuide: "打开 bailian.console.aliyun.com → API-KEY 管理创建 Key。",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    badge: "多模型聚合",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
    costHint: "支持任意切换海外轻量旗舰或 `:free` 免费模型（需服务器可访问海外）。",
    keyGuide: "打开 openrouter.ai/keys 生成 Key。",
  },
  {
    id: "custom",
    label: "自定义 / Sub2API 中转站",
    badge: "完全自由",
    baseUrl: "",
    model: "",
    costHint: "支持任意 OpenAI 兼容 `/v1/chat/completions` 接口（含自建中转站与本机 Ollama）。",
    keyGuide: "填写中转站地址（如 https://your-relay.example/v1）、模型名与专用子 Key。",
  },
];

export function suggestedImportTarget(adapter: string, baseUrl: string | null): { baseUrl: string; defaultModel: string } {
  if (adapter === "glmcoding") {
    return {
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
      defaultModel: "glm-4-flash",
    };
  }
  const cleanBase = (baseUrl ?? "").trim().replace(/\/+$/, "");
  if (cleanBase) {
    return {
      baseUrl: cleanBase.endsWith("/v1") ? cleanBase : `${cleanBase}/v1`,
      defaultModel: "gpt-4o-mini",
    };
  }
  return { baseUrl: "", defaultModel: "" };
}
