import { NextResponse } from "next/server";
import { archiveAccount, getAccount, updateAccount } from "@/db/repositories";
import { accountSchema, assertSameOrigin, safeUrl } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const account = getAccount(Number((await context.params).id));
  return account ? NextResponse.json({ account }) : NextResponse.json({ error: "账户不存在" }, { status: 404 });
}

export async function PATCH(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const body = accountSchema.partial().parse(await request.json());
    if (body.credential && body.credential.length < 4) throw new Error("凭据长度无效");
    const account = updateAccount(Number((await context.params).id), { ...body, baseUrl: body.baseUrl === undefined ? undefined : safeUrl(body.baseUrl) });
    return account ? NextResponse.json({ account }) : NextResponse.json({ error: "账户不存在" }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    archiveAccount(Number((await context.params).id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "删除失败" }, { status: 400 });
  }
}
