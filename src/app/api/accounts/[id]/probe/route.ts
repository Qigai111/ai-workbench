import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { acquireSyncLock, getAccount, getCredential, releaseSyncLock, updateCapabilities } from "@/db/repositories";
import { sanitizeAdapterError } from "@/lib/adapters/newapi";
import { getAdapter } from "@/lib/adapters/registry";
import { assertSameOrigin, SameOriginError } from "@/lib/validation";

export const POST = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  let secret: string | undefined;
  try {
    assertSameOrigin(request);
    const id = Number((await params).id);
    if (!getAccount(id)) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
    const lockOwner = randomUUID();
    if (!acquireSyncLock(id, 90, lockOwner)) return NextResponse.json({ error: "该账户正在同步，请稍后再试" }, { status: 409 });
    try {
      const account = getAccount(id);
      if (!account) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
      if (account.adapter === "manual") throw new Error("手动账户不需要连接测试");
      if (account.adapter === "codex") throw new Error("请刷新用量以检查 Codex 授权与额度");
      const credential = getCredential(id);
      if (!credential) throw new Error("未配置账户访问凭据");
      secret = credential.secret;
      const result = await getAdapter(account.adapter).probe(account, secret);
      if (!result.capabilities.account) throw new Error("账户认证失败，请检查账户访问凭据");
      updateCapabilities(id, result.capabilities, result.quotaPerUnit, new Date().toISOString());
      return NextResponse.json({ capabilities: result.capabilities, quotaPerUnit: result.quotaPerUnit });
    } finally {
      releaseSyncLock(id, lockOwner);
    }
  } catch (error) {
    if (error instanceof SameOriginError) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    return NextResponse.json({ error: sanitizeAdapterError(error, secret) }, { status: 400 });
  }
});
