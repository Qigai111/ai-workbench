import { NextResponse } from "next/server";
import { login, sessionSeconds } from "@/db/identity";
import { checkAuthOrigin, sessionCookie } from "@/lib/auth";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  let origin: URL;
  try { origin = checkAuthOrigin(request); } catch {
    return NextResponse.json({ error: "登录请求来源无效" }, { status: 403, headers });
  }
  const reader = request.body?.getReader();
  if (!reader) return NextResponse.json({ error: "请输入用户名和密码" }, { status: 400, headers });
  let username: unknown;
  let password: unknown;
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        void reader.cancel().catch(() => {});
        throw new Error("登录请求过大");
      }
      chunks.push(value);
    }
    ({ username, password } = JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    return NextResponse.json({ error: "登录请求格式有误" }, { status: 400, headers });
  }
  if (typeof username !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "请输入用户名和密码" }, { status: 400, headers });
  }
  const result = await login(username, password);
  if (result.status !== "ok") return NextResponse.json({ error: result.status === "limited" ? "尝试次数过多，请稍后再试" : "用户名或密码不正确" },
    { status: result.status === "limited" ? 429 : 401, headers });
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(sessionCookie, result.token, { httpOnly: true, sameSite: "lax", secure: origin.protocol === "https:", path: "/", maxAge: sessionSeconds });
  return response;
}
