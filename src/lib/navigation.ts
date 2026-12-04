export const workspaces = {
  home: { label: "总览", href: "/", views: [] },
  ai: { label: "账户与用量", href: "/ai", views: [
    { label: "账户额度", href: "/ai" }, { label: "共享额度", href: "/ai/quota" }, { label: "用量分析", href: "/ai/usage" }, { label: "Codex 本机同步", href: "/ai/codex-connector" },
  ] },
  finance: { label: "订阅与账单", href: "/finance", views: [] },
  discover: { label: "AI 发现", href: "/discover", views: [
    { label: "AI 选型", href: "/discover" }, { label: "资讯与渠道", href: "/discover/news" }, { label: "Skill 仓库", href: "/discover/skills" },
  ] },
  team: { label: "团队空间", href: "/resources", views: [
    { label: "资料与动态", href: "/resources" }, { label: "团队排行", href: "/team" },
  ] },
  settings: { label: "设置", href: "/settings", views: [
    { label: "资料与安全", href: "/settings" }, { label: "同步与备份", href: "/settings/system" },
  ] },
} as const;

export type Workspace = keyof typeof workspaces;
export const primaryWorkspaces = ["home", "ai", "finance", "discover", "team"] as const;

export function activeWorkspace(pathname: string): Workspace | undefined {
  if (pathname === "/") return "home";
  switch (pathname.split("/")[1]) {
    case "ai": return "ai";
    case "finance": case "subscriptions": return "finance";
    case "discover": return "discover";
    case "resources": case "information": case "team": case "share": return "team";
    case "settings": return "settings";
  }
}
