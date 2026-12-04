import { NextResponse } from "next/server";
import { z } from "zod";
import { inspectInviteToken, redeemInviteToken, sessionSeconds } from "@/db/identity";
import { checkAuthOrigin, sessionCookie } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

const redeemSchema = z.strictObject({
  token: z.string().trim().min(20).max(64),
  username: z.string().trim().min(3).max(40),
  teamAlias: z.string().trim().max(32).optional().default(""),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});

export function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return NextResponse.json(inspectInviteToken(token), { headers });
}

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  let origin: URL;
  try {
    origin = checkAuthOrigin(request);
  } catch {
    return NextResponse.json({ error: "注册请求来源无效" }, { status: 403, headers });
  }

  let body: unknown;
  try {
    body = await readAuthBody(request, 8 * 1024);
  } catch {
    return NextResponse.json({ error: "请求格式有误" }, { status: 400, headers });
  }

  const parsed = redeemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: `请检查输入：用户名 3–40 位，密码须为 ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} 位` }, { status: 400, headers });
  }

  const result = await redeemInviteToken(parsed.data.token, {
    username: parsed.data.username,
    password: parsed.data.password,
    teamAlias: parsed.data.teamAlias || undefined,
  });

  if (result.status !== "ok") {
    const status =
      result.status === "limited" ? 429 :
      result.status === "duplicate" || result.status === "alias_error" ? 409 :
      result.status === "invalid_invite" ? 410 :
      400;
    return NextResponse.json({ error: result.message }, { status, headers });
  }

  const response = NextResponse.json({ ok: true, username: result.username }, { headers });
  response.cookies.set(sessionCookie, result.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.protocol === "https:",
    path: "/",
    maxAge: sessionSeconds,
  });
  return response;
}
