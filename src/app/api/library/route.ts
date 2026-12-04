import { z } from "zod";
import { changeLibrary, readLibrary, saveLibrary } from "@/db/library";
import { sessionUser } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { workspaceId } from "@/lib/workspace";
import { readAuthBody } from "@/lib/auth-body";
import { bodyLabel, isKnowledgeKind, libraryKinds } from "@/lib/library";
import { assertSameOrigin } from "@/lib/validation";

const save = z.strictObject({ action: z.literal("save"), id: z.uuid().optional(), kind: z.enum(Object.keys(libraryKinds) as (keyof typeof libraryKinds)[]),
  title: z.string().trim().min(1).max(120), body: z.string().trim().max(60_000), url: z.string().trim().max(1000), tags: z.string().trim().max(160),
  tool: z.string().trim().max(100), version: z.string().trim().max(60), license: z.string().trim().max(100),
  task: z.string().trim().max(300).default(""), model: z.string().trim().max(100).default(""), channel: z.string().trim().max(160).default(""),
  outcome: z.string().trim().max(4000).default(""), promptExample: z.string().trim().max(4000).default(""),
  pricing: z.string().trim().max(500).default(""), region: z.string().trim().max(500).default("") });
const modify = z.strictObject({ action: z.enum(["publish", "withdraw", "delete"]), id: z.uuid() });

export const GET = withWorkspace((request) => {
  const params = new URL(request.url).searchParams;
  const mode = params.get("mode") ?? "resources";
  const scope = params.get("scope") ?? "team";
  if ((mode !== "resources" && mode !== "information" && mode !== "all") || (scope !== "team" && scope !== "mine")) {
    return Response.json({ error: "资源类别无效" }, { status: 400 });
  }
  return Response.json({ mode, scope, entries: readLibrary(mode, scope) });
});

export const POST = withWorkspace(async (request) => {
  try { assertSameOrigin(request); } catch { return Response.json({ error: "请求来源无效" }, { status: 403 }); }
  const parsed = z.union([save, modify]).safeParse(await readAuthBody(request, 256 * 1024).catch(() => null));
  if (!parsed.success) return Response.json({ error: "请检查标题和内容长度" }, { status: 400 });
  if (sessionUser(requestToken(request))?.id !== workspaceId()) return Response.json({ error: "请先登录" }, { status: 401 });
  const input = parsed.data;
  let found: boolean;
  if (input.action === "save") {
    let url: URL | undefined;
    try { if (input.url) url = new URL(input.url); } catch { return Response.json({ error: "来源链接无效" }, { status: 400 }); }
    if (url && (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)) {
      return Response.json({ error: "请使用不含登录凭据的 HTTP(S) 链接" }, { status: 400 });
    }
    if (input.kind === "link" && !url) return Response.json({ error: "请填写来源链接" }, { status: 400 });
    if (input.kind === "skill" && !url && !input.body) return Response.json({ error: "Skill 请填写 SKILL.md 内容或源码地址（至少填一项）" }, { status: 400 });
    if (input.kind === "channel" && !url) return Response.json({ error: "请填写服务入口网址" }, { status: 400 });
    if (input.kind === "channel" && url) {
      const keys = [...url.searchParams.keys(), ...new URLSearchParams(url.hash.slice(1)).keys()];
      if (keys.some((key) => /^(?:access[-_]?token|refresh[-_]?token|id[-_]?token|token|api[-_]?key|client[-_]?secret|password)$/i.test(key))) {
        return Response.json({ error: "请填写服务的公开入口网址，移除个人认证参数。" }, { status: 400 });
      }
    }
    if (isKnowledgeKind(input.kind) && !input.task) return Response.json({ error: "请填写适用任务" }, { status: 400 });
    if (input.kind !== "link" && input.kind !== "skill" && !input.body) return Response.json({ error: `请填写${bodyLabel(input.kind)}` }, { status: 400 });
    if (input.kind === "case" && !input.outcome) return Response.json({ error: "请填写实际效果与经验" }, { status: 400 });
    found = saveLibrary({ ...input, url: url?.href ?? "" }, input.id);
  } else found = changeLibrary(input.action, input.id);
  return found ? Response.json({ ok: true }) : Response.json({ error: "条目不存在" }, { status: 404 });
});
