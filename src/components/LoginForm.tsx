"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { apiRequest } from "@/components/ClientPage";

export function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setPending(true);
    try {
      await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ username: form.get("username"), password: form.get("password") }) });
      window.location.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "登录失败，请重试");
      setPending(false);
    }
  }

  return <form className="login-form" action="/api/auth/login" method="post" onSubmit={submit}>
    <div className="field"><label htmlFor="login-username">用户名</label><input id="login-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={40} /></div>
    <div className="field"><label htmlFor="login-password">密码</label><div className="login-password">
      <input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required maxLength={256} />
      <button type="button" className="icon-button" aria-label={showPassword ? "隐藏密码" : "显示密码"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </div></div>
    {error && <p className="notice" role="alert">{error}</p>}
    <button className="button primary" type="submit" disabled={pending}>{pending ? "正在登录…" : "登录"}</button>
  </form>;
}
