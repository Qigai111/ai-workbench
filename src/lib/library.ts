export const resourceKinds = { case: "使用案例", guide: "操作指南", channel: "AI 渠道", link: "链接", prompt: "提示词", template: "模板", skill: "Skill" } as const;
export const informationKinds = { notice: "团队公告", release: "模型与套餐变动", status: "服务状态" } as const;
export const libraryKinds = { ...resourceKinds, ...informationKinds };
export type LibraryKind = keyof typeof libraryKinds;
export type LibraryMode = "resources" | "information";
export const kindsFor = (mode: LibraryMode | "all") => mode === "all" ? libraryKinds : mode === "resources" ? resourceKinds : informationKinds;
export type LibraryFilter = LibraryKind | "updates" | "";
export function libraryFilter(value: string | null): LibraryFilter {
  return value === "updates" || (value && Object.hasOwn(libraryKinds, value)) ? value as LibraryFilter : "";
}

export interface LibraryFields {
  kind: LibraryKind; title: string; body: string; url: string; tags: string; tool: string; version: string; license: string;
  task: string; model: string; channel: string; outcome: string; promptExample: string; pricing: string; region: string;
}

export interface LibraryEntry extends LibraryFields {
  id: string; publishedAt: string | null; updatedAt: string; author: string; editable: boolean;
}

export function isKnowledgeKind(kind: LibraryKind) {
  return kind === "case" || kind === "guide" || kind === "channel";
}

export function bodyLabel(kind: LibraryKind) {
  switch (kind) {
    case "case": return "实际操作过程";
    case "guide": return "操作步骤";
    case "channel": return "开通与使用方法";
    case "skill": return "SKILL.md 或摘要";
    case "link": return "说明";
    default: return "内容";
  }
}

export const searchFields = { all: "全部字段", task: "任务", tool: "工具", model: "模型", channel: "渠道" } as const;
export type SearchField = keyof typeof searchFields;

const normalize = (text: string) => text.normalize("NFKC").trim().toLowerCase();

export function isChannelExperience(entry: LibraryEntry, channel: string) {
  return (entry.kind === "case" || entry.kind === "guide") && Boolean(channel.trim()) && normalize(entry.channel) === normalize(channel);
}

export function entryMatches(entry: LibraryEntry, kind: LibraryFilter, query: string, field: SearchField) {
  if (kind === "updates" ? !Object.hasOwn(informationKinds, entry.kind) : kind && entry.kind !== kind) return false;
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const channel = entry.kind === "channel" ? [entry.title, entry.url].join(" ") : entry.channel;
  const text = field === "all" ? [libraryKinds[entry.kind], entry.title, entry.author, entry.tags, entry.body, entry.task, entry.tool,
    entry.model, entry.channel, entry.outcome, entry.promptExample, entry.pricing, entry.region, entry.version, entry.license, entry.url].join(" ")
    : field === "channel" ? channel : entry[field];
  const haystack = normalize(text);
  return terms.every((term) => haystack.includes(term));
}

// Only an application-generated entry ID can be a sign-in return target.
export function librarySharePath(id: unknown): string | null {
  return typeof id === "string" && id.length === 36 && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id) ? `/share/${id}` : null;
}
