import { z } from "zod";
import { changeLibrary, readLibrary, saveLibrary } from "@/db/library";
import { withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { libraryKinds } from "@/lib/library";
import { assertSameOrigin } from "@/lib/validation";

const save = z.strictObject({ action: z.literal("save"), id: z.uuid().optional(), kind: z.enum(Object.keys(libraryKinds) as (keyof typeof libraryKinds)[]),
  title: z.string().trim().min(1).max(120), body: z.string().trim().max(20_000), url: z.string().trim().max(1000), tags: z.string().trim().max(160),
  tool: z.string().trim().max(100), version: z.string().trim().max(60), license: z.string().trim().max(100) });
const modify = z.strictObject({ action: z.enum(["publish", "withdraw", "delete"]), id: z.uuid() });

export const GET = withWorkspace((request) => {
  const params = new URL(request.url).searchParams;
  const mode = params.get("mode") ?? "resources";
  const scope = params.get("scope") ?? "team";
  if ((mode !== "resources" && mode !== "information") || (scope !== "team" && scope !== "mine")) {
    return Response.json({ error: "资源类别无效" }, { status: 400 });
  }
  return Response.json({ mode, scope, entries: readLibrary(mode, scope) });
});

export const POST = withWorkspace(async (request) => {
  try { assertSameOrigin(request); } catch { return Response.json({ error: "请求来源无效" }, { status: 403 }); }
  const parsed = z.union([save, modify]).safeParse(await readAuthBody(request, 128 * 1024).catch(() => null));
  if (!parsed.success) return Response.json({ error: "请检查标题和内容长度" }, { status: 400 });
  const input = parsed.data;
  let found: boolean;
  if (input.action === "save") {
    let url: URL | undefined;
    try { if (input.url) url = new URL(input.url); } catch { return Response.json({ error: "来源链接无效" }, { status: 400 }); }
    if (url && (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)) {
      return Response.json({ error: "请使用不含登录凭据的 HTTP(S) 链接" }, { status: 400 });
    }
    if ((input.kind === "link" || input.kind === "skill") && !url) return Response.json({ error: "请填写链接或源码地址" }, { status: 400 });
    if (input.kind !== "link" && input.kind !== "skill" && !input.body) return Response.json({ error: "请填写内容" }, { status: 400 });
    found = saveLibrary({ ...input, url: url?.href ?? "" }, input.id);
  } else found = changeLibrary(input.action, input.id);
  return found ? Response.json({ ok: true }) : Response.json({ error: "条目不存在" }, { status: 404 });
});
