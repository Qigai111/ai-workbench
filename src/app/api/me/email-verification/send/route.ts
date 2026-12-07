import { NextResponse } from "next/server";
import { z } from "zod";
import { issueEmailVerificationCode, normalizeEmail, sessionUser } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { isEmailDeliveryConfigured, sendVerificationCodeEmail } from "@/lib/email";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";

const bodySchema = z.object({
  email: z.email().max(254),
});

export const POST = withWorkspace(async (request) => {
  const headers = { "Cache-Control": "no-store" };
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401, headers });

    const { email } = bodySchema.parse(await readAuthBody(request, 2048));
    const normalized = normalizeEmail(email);

    if (!isEmailDeliveryConfigured()) {
      return NextResponse.json(
        { error: "站点尚未配置邮件发送服务，请联系管理员在环境变量中配置发信邮箱" },
        { status: 503, headers },
      );
    }

    const issued = issueEmailVerificationCode({
      email: normalized,
      purpose: "verify",
      userId: user.id,
    });
    if (issued.status === "limited") {
      return NextResponse.json(
        { error: issued.message, retryAfterSeconds: issued.retryAfterSeconds },
        { status: 429, headers: { ...headers, "Retry-After": String(issued.retryAfterSeconds) } },
      );
    }
    if (issued.status === "conflict") {
      return NextResponse.json({ error: issued.message }, { status: 409, headers });
    }

    try {
      await sendVerificationCodeEmail({
        to: normalized,
        code: issued.code,
        purpose: "verify",
        expiresMinutes: issued.expiresMinutes,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "发送验证邮件失败，请稍后重试";
      return NextResponse.json({ error: message }, { status: 502, headers });
    }

    return NextResponse.json(
      {
        ok: true,
        cooldownSeconds: issued.cooldownSeconds,
        message: "6 位验证码已发送至邮箱，请在 10 分钟内输入完成验证",
      },
      { headers },
    );
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403, headers });
    }
    return NextResponse.json({ error: formatClientError(error, "请输入有效的邮箱地址") }, { status: 400, headers });
  }
});
