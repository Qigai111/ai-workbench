import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeEmail, sessionUser, verifyUserEmailCode } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";

const bodySchema = z.object({
  email: z.email().max(254),
  code: z.string().trim().regex(/^\d{6}$/, "请输入 6 位数字验证码"),
});

export const POST = withWorkspace(async (request) => {
  const headers = { "Cache-Control": "no-store" };
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401, headers });

    const parsed = bodySchema.parse(await readAuthBody(request, 2048));
    const result = verifyUserEmailCode(user.id, normalizeEmail(parsed.email), parsed.code);
    if (result.status === "limited") {
      return NextResponse.json(
        { error: result.message, retryAfterSeconds: result.retryAfterSeconds },
        { status: 429, headers: { ...headers, "Retry-After": String(result.retryAfterSeconds) } },
      );
    }
    if (result.status === "conflict") {
      return NextResponse.json({ error: result.message }, { status: 409, headers });
    }
    if (result.status !== "ok") {
      return NextResponse.json({ error: "验证码不正确或已过期，请重新获取" }, { status: 400, headers });
    }

    return NextResponse.json(
      { ok: true, email: result.email, verifiedAt: result.verifiedAt },
      { headers },
    );
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403, headers });
    }
    return NextResponse.json({ error: formatClientError(error, "邮箱验证失败") }, { status: 400, headers });
  }
});
