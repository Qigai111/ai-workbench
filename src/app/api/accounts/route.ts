import { NextResponse } from "next/server";
import { accountSchema, assertSameOrigin, safeUrl } from "@/lib/validation";
import { createAccount, listAccounts, queueSyncRequest } from "@/db/repositories";

export function GET() {
  return NextResponse.json({ accounts: listAccounts() });
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = accountSchema.parse(await request.json());
    const isPlanWindow = body.adapter === "opencodego" || body.adapter === "glmcoding";
    if (body.kind === "relay" && !isPlanWindow && body.adapter !== "manual" && (!body.baseUrl || !body.credential)) throw new Error("自动同步账户需要站点地址和账户凭据");
    if (body.kind === "relay" && isPlanWindow && !body.credential) throw new Error("该适配器需要填写 API Key");
    const account = createAccount({ ...body, baseUrl: safeUrl(body.baseUrl) });
    if (account.kind === "relay" && account.adapter !== "manual") queueSyncRequest(account.id);
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
}
