import { NextResponse } from "next/server";
import { login, sessionSeconds } from "@/db/identity";
import { checkAuthOrigin, sessionCookie } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  let origin: URL;
  try { origin = checkAuthOrigin(request); } catch {
    return NextResponse.json({ error: "登录请求来源无效" }, { status: 403, headers });
  }
  let username: unknown;
  let password: unknown;
  try {
    ({ username, password } = await readAuthBody(request) as { username?: unknown; password?: unknown });
  } catch {
    return NextResponse.json({ error: "登录请求格式有误" }, { status: 400, headers });
  }
  if (typeof username !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "请输入用户名和密码" }, { status: 400, headers });
  }
  const result = await login(username, password);
  if (result.status !== "ok") {
    if (result.status === "limited") {
      return NextResponse.json(
        { error: result.message, retryAfterSeconds: result.retryAfterSeconds },
        { status: 429, headers: { ...headers, "Retry-After": String(result.retryAfterSeconds) } },
      );
    }
    return NextResponse.json({ error: "用户名或密码不正确" }, { status: 401, headers });
  }
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(sessionCookie, result.token, { httpOnly: true, sameSite: "lax", secure: origin.protocol === "https:", path: "/", maxAge: sessionSeconds });
  return response;
}
