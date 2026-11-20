import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { accountSchema, assertCodexAccount, assertSameOrigin, safeUrl, sub2apiBaseUrl } from "@/lib/validation";
import { createAccount, listAccounts, queueSyncRequest } from "@/db/repositories";
import { isSub2ApiKey } from "@/lib/sub2api";

export const GET = withWorkspace(() => {
  return NextResponse.json({ accounts: listAccounts() });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const body = accountSchema.parse(await request.json());
    if (body.adapter === "codex") {
      assertCodexAccount(body);
      return NextResponse.json({ account: createAccount({ name: body.name, kind: "relay", adapter: "codex" }) }, { status: 201 });
    }
    const isPlanWindow = body.adapter === "opencodego" || body.adapter === "glmcoding";
    const isSub2Api = body.adapter === "sub2api";
    if (isSub2Api && (body.kind !== "relay" || !body.credential || !isSub2ApiKey(body.credential))) throw new Error("Sub2API 中转站需要有效的模型 API Key");
    if (body.kind === "relay" && !isPlanWindow && body.adapter !== "manual" && (!body.baseUrl || !body.credential)) throw new Error("自动同步账户需要站点地址和账户凭据");
    if (body.kind === "relay" && isPlanWindow && !body.credential) throw new Error("该适配器需要填写 API Key");
    const account = createAccount({ ...body, baseUrl: isSub2Api ? sub2apiBaseUrl(body.baseUrl) : safeUrl(body.baseUrl), credentialKind: isSub2Api ? "model_key" : body.credentialKind });
    if (account.kind === "relay" && account.adapter !== "manual") queueSyncRequest(account.id);
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});
