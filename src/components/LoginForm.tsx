"use client";

import { useState, type FormEvent } from "react";
import { apiRequest } from "@/components/ClientPage";
import { PasswordField } from "@/components/PasswordField";
import { useToast } from "@/components/ToastProvider";
import { parseError } from "@/lib/error-handler";

export function LoginForm({ destination }: { destination: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setPending(true);
    try {
      await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ username: form.get("username"), password: form.get("password") }) });
      toast.success("登录成功");
      window.location.replace(destination);
    } catch (cause) {
      const errorInfo = parseError(cause);
      setError(errorInfo.message);
      setPending(false);
    }
  }

  return <form className="login-form" action="/api/auth/login" method="post" onSubmit={submit}>
    <div className="field"><label htmlFor="login-username">用户名</label><input id="login-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={40} /></div>
    <PasswordField id="login-password" name="password" label="密码" autoComplete="current-password" required />
    {error && <p className="notice" role="alert">{error}</p>}
    <button className="button primary" type="submit" disabled={pending}>{pending ? "正在登录…" : "登录"}</button>
  </form>;
}
