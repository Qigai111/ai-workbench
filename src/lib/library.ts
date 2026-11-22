export const resourceKinds = { link: "链接", prompt: "提示词", template: "模板", skill: "Skill" } as const;
export const informationKinds = { notice: "团队公告", release: "模型与套餐变动", status: "服务状态" } as const;
export const libraryKinds = { ...resourceKinds, ...informationKinds };
export type LibraryKind = keyof typeof libraryKinds;
export type LibraryMode = "resources" | "information";
export const kindsFor = (mode: LibraryMode) => mode === "resources" ? resourceKinds : informationKinds;

export interface LibraryFields {
  kind: LibraryKind; title: string; body: string; url: string; tags: string; tool: string; version: string; license: string;
}

export interface LibraryEntry extends LibraryFields {
  id: string; publishedAt: string | null; updatedAt: string; author: string; editable: boolean;
}
