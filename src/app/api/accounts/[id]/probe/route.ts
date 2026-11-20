import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { acquireSyncLock, getAccount, getCredential, releaseSyncLock, updateCapabilities } from "@/db/repositories";
import { getAdapter } from "@/lib/adapters/registry";
import { assertSameOrigin } from "@/lib/validation";

export const POST = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const id = Number((await params).id);
    if (!getAccount(id)) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
    if (!acquireSyncLock(id, 90)) return NextResponse.json({ error: "该账户正在同步，请稍后再试" }, { status: 409 });
    try {
      const account = getAccount(id);
      if (!account) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
      if (account.adapter === "codex") throw new Error("请刷新用量以检查 Codex 授权与额度");
      const credential = getCredential(id);
      if (!credential) throw new Error("未配置账户访问凭据");
      const result = await getAdapter(account.adapter).probe(account, credential.secret);
      if (!result.capabilities.account) throw new Error("账户认证失败，请检查账户访问凭据");
      updateCapabilities(id, result.capabilities, result.quotaPerUnit, new Date().toISOString());
      return NextResponse.json({ capabilities: result.capabilities, quotaPerUnit: result.quotaPerUnit });
    } finally {
      releaseSyncLock(id);
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "连接测试失败" }, { status: 400 });
  }
});
