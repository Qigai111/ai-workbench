import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { acquireSyncLock, archiveAccount, getAccount, queueSyncRequest, releaseSyncLock, updateAccount } from "@/db/repositories";
import { accountPatchSchema, assertCodexAccount, assertSameOrigin, safeUrl, sub2apiBaseUrl } from "@/lib/validation";
import { isSub2ApiKey } from "@/lib/sub2api";

type Context = { params: Promise<{ id: string }> };

export const GET = withWorkspace(async (_request, context: Context) => {
  const account = getAccount(Number((await context.params).id));
  return account ? NextResponse.json({ account }) : NextResponse.json({ error: "账户不存在" }, { status: 404 });
});

export const PATCH = withWorkspace(async (request, context: Context) => {
  try {
    assertSameOrigin(request);
    const body = accountPatchSchema.parse(await request.json());
    if (body.credential && body.credential.length < 4) throw new Error("凭据长度无效");
    const id = Number((await context.params).id);
    const current = getAccount(id);
    if (!current) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
    const adapter = body.adapter ?? current.adapter;
    if (adapter === "codex" || current.adapter === "codex") {
      if (adapter !== current.adapter) throw new Error("请为不同的数据来源创建新账户");
      assertCodexAccount(body);
      return NextResponse.json({ account: updateAccount(id, { name: body.name }) });
    }
    const baseUrl = adapter === "sub2api" ? sub2apiBaseUrl(body.baseUrl === undefined ? current.baseUrl : body.baseUrl) : body.baseUrl === undefined ? undefined : safeUrl(body.baseUrl);
    const usesSnapshot = [adapter, current.adapter].some((name) => name === "sub2api" || name === "glmcoding");
    const targetChanged = adapter !== current.adapter || (baseUrl !== undefined && baseUrl !== current.baseUrl);
    if (adapter === "sub2api" && (body.kind ?? current.kind) !== "relay") throw new Error("Sub2API 只支持中转站账户");
    if (adapter === "sub2api" && body.credential && !isSub2ApiKey(body.credential)) throw new Error("Sub2API 模型 Key 格式无效");
    if (usesSnapshot && (targetChanged || !current.credentialHint) && !body.credential) throw new Error("更换适配器或站点时，请输入对应的 API Key");
    const reconfigure = usesSnapshot && (targetChanged || Boolean(body.credential));
    if (reconfigure && !acquireSyncLock(id, 90)) return NextResponse.json({ error: "该账户正在同步，请稍后再保存" }, { status: 409 });
    let account;
    try {
      account = updateAccount(id, { ...body, baseUrl, credentialKind: adapter === "sub2api" ? "model_key" : body.credentialKind });
      if (reconfigure && (account?.adapter === "sub2api" || account?.adapter === "glmcoding")) queueSyncRequest(id);
    } finally {
      if (reconfigure) releaseSyncLock(id);
    }
    return account ? NextResponse.json({ account }) : NextResponse.json({ error: "账户不存在" }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});

export const DELETE = withWorkspace(async (request, context: Context) => {
  try {
    assertSameOrigin(request);
    archiveAccount(Number((await context.params).id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "删除失败" }, { status: 400 });
  }
});
