"use client";

import { useState, type FormEvent } from "react";
import { apiRequest } from "@/components/ClientPage";
import { PasswordField } from "@/components/PasswordField";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

export function InviteRegisterForm({ token }: { token: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const username = String(form.get("username") ?? "").trim();
    const teamAlias = String(form.get("teamAlias") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirmPassword") ?? "");

    if (password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }

    setError("");
    setPending(true);
    try {
      await apiRequest("/api/auth/invite", {
        method: "POST",
        body: JSON.stringify({ token, username, teamAlias, password }),
      });
      window.location.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "注册失败，请稍后重试");
      setPending(false);
    }
  }

  return (
    <form className="login-form" method="post" onSubmit={submit}>
      <div className="field">
        <label htmlFor="invite-username">登录名（英文/数字，3–40 位）</label>
        <input
          id="invite-username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="例如 alice"
          required
          minLength={3}
          maxLength={40}
        />
      </div>
      <div className="field">
        <label htmlFor="invite-alias">团队显示代号（可选，可填中文昵称）</label>
        <input
          id="invite-alias"
          name="teamAlias"
          placeholder="例如 小王（留空则显示匿名编号）"
          maxLength={32}
        />
      </div>
      <PasswordField
        id="invite-password"
        name="password"
        label={`设置登录密码（至少 ${MIN_PASSWORD_LENGTH} 位）`}
        autoComplete="new-password"
        required
      />
      <PasswordField
        id="invite-password-confirm"
        name="confirmPassword"
        label="再次确认密码"
        autoComplete="new-password"
        required
      />
      {error && <p className="notice" role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={pending}>
        {pending ? "正在创建工作区…" : "创建账号并进入工作台"}
      </button>
    </form>
  );
}
