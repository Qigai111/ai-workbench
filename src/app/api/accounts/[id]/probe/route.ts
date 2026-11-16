import { NextResponse } from "next/server";
import { getAccount, getCredential, updateCapabilities } from "@/db/repositories";
import { getAdapter } from "@/lib/adapters/registry";
import { assertSameOrigin } from "@/lib/validation";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const account = getAccount(Number((await params).id));
    if (!account) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
    const credential = getCredential(account.id);
    if (!credential) throw new Error("未配置账户访问凭据");
    const result = await getAdapter(account.adapter).probe(account, credential.secret);
    if (!result.capabilities.account) throw new Error("账户认证失败，请检查账户访问凭据");
    updateCapabilities(account.id, result.capabilities, result.quotaPerUnit, new Date().toISOString());
    return NextResponse.json({ capabilities: result.capabilities, quotaPerUnit: result.quotaPerUnit });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "连接测试失败" }, { status: 400 });
  }
}
