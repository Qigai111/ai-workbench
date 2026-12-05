"use client";

import { useState, type FormEvent } from "react";
import { LockKeyhole, Save, ShieldCheck, UserRound } from "lucide-react";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClientPage, apiRequest, useApi } from "@/components/ClientPage";
import { PasswordField } from "@/components/PasswordField";
import { PasswordStrengthIndicator } from "@/components/PasswordStrengthIndicator";
import { useToast } from "@/components/ToastProvider";
import { parseError } from "@/lib/error-handler";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

interface ProfileResponse {
  profile: { username: string; teamAlias: string };
  workspace: { accounts: number; subscriptions: number };
}

function CredentialsForm({ username }: { username: string }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const toast = useToast();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(event.currentTarget);
    const nextUsername = String(values.get("username") ?? "").trim().toLowerCase();
    const currentPassword = String(values.get("currentPassword") ?? "");
    const newPwd = String(values.get("newPassword") ?? "");
    if (newPwd !== values.get("confirmPassword")) {
      setError("两次输入的新密码不一致");
      return;
    }
    if (nextUsername === username && !newPwd) {
      setError("请更改登录名或填写新密码");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await apiRequest("/api/auth/credentials", {
        method: "POST",
        body: JSON.stringify({ username: nextUsername, currentPassword, newPassword: newPwd || undefined }),
      });
      toast.success("登录信息已更新，即将跳转到登录页");
      setTimeout(() => window.location.replace("/login?updated=1"), 1000);
    } catch (cause) {
      const errorInfo = parseError(cause);
      setError(errorInfo.message);
      setSaving(false);
    }
  }

  return <form className="form" method="post" action="/api/auth/credentials" onSubmit={save}>
    <div className="field"><label htmlFor="login-name">登录名</label><input id="login-name" name="username" defaultValue={username} autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={40} /></div>
    <PasswordField id="current-password" name="currentPassword" label="当前密码" autoComplete="current-password" required />
    <div className="form-row">
      <div className="field">
        <PasswordField id="new-password" name="newPassword" label="新密码" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} describedBy="password-hint" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        <PasswordStrengthIndicator password={newPassword} />
      </div>
      <PasswordField id="confirm-password" name="confirmPassword" label="确认新密码" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} />
    </div>
    <p className="profile-hint" id="password-hint">新密码须为 {MIN_PASSWORD_LENGTH}–{MAX_PASSWORD_LENGTH} 个字符，只改登录名时留空。保存后需重新登录。</p>
    {error && <div className="notice" role="alert">{error}</div>}
    <div className="form-actions"><button className="button primary" disabled={saving}><Save size={15} aria-hidden="true" />{saving ? "保存中" : "保存登录信息"}</button></div>
  </form>;
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { data, refresh, error } = useApi<ProfileResponse>("/api/profile", {
    profile: { username: "", teamAlias: "" },
    workspace: { accounts: 0, subscriptions: 0 },
  });
  const [alias, setAlias] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const currentAlias = alias ?? data.profile.teamAlias;

  const save = async () => {
    setSaving(true);
    try {
      await apiRequest("/api/profile", { method: "PATCH", body: JSON.stringify({ teamAlias: currentAlias }) });
      await refresh();
      setAlias(null);
      router.refresh();
      toast.success("个人资料已保存，团队榜会显示新的代号");
    } catch (cause) {
      const errorInfo = parseError(cause);
      toast.error(errorInfo.message);
    } finally {
      setSaving(false);
    }
  };

  return <ClientPage>
    <WorkspaceHeader area="settings" />
    {error && <div className="notice page-error" role="alert">{error}</div>}
    <div className="profile-layout">
      <section className="panel" aria-labelledby="profile-heading">
        <div className="panel-header"><div><h2 id="profile-heading">团队资料</h2><p>团队榜使用代号展示，不公开账户名称和登录用户名。</p></div><UserRound size={21} aria-hidden="true" /></div>
        <form className="form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <div className="field"><label htmlFor="profile-alias">团队代号</label><input id="profile-alias" aria-describedby="profile-alias-hint" maxLength={32} disabled={saving || !data.profile.username} value={currentAlias} onChange={(event) => setAlias(event.target.value)} placeholder="例如：北极星" autoComplete="nickname" /><span className="profile-hint" id="profile-alias-hint">最多 32 个字符，团队内唯一。留空时显示为「成员 NN」。</span></div>
          <div className="form-actions"><button className="button primary" disabled={saving || (alias === null)}><Save size={15} aria-hidden="true" />{saving ? "保存中" : "保存团队代号"}</button></div>
        </form>
      </section>
      <section className="panel" aria-labelledby="workspace-heading">
        <div className="panel-header"><div><h2 id="workspace-heading">我的工作区</h2><p>只有你能管理此工作区的 AI 账户、订阅和预算。</p></div><ShieldCheck size={21} aria-hidden="true" /></div>
        <dl className="workspace-stats">
          <div><dt><Link className="text-link" href="/ai">AI 账户</Link></dt><dd>{data.profile.username ? data.workspace.accounts : "—"}</dd></div>
          <div><dt><Link className="text-link" href="/finance#subscriptions">已记录订阅</Link></dt><dd>{data.profile.username ? data.workspace.subscriptions : "—"}</dd></div>
        </dl>
      </section>
      <section className="panel" aria-labelledby="security-heading">
        <div className="panel-header"><h2 id="security-heading">登录与安全</h2><LockKeyhole size={21} aria-hidden="true" /></div>
        {data.profile.username && <CredentialsForm key={data.profile.username} username={data.profile.username} />}
        <div className="form">
          <div className="profile-security-row"><span>会话策略</span><strong>7 天，退出即撤销</strong></div>
          <div className="notice">可在顶栏点击「切换账号」退出并登录其他用户。忘记密码时联系管理员重设；重设会立即撤销旧会话。</div>
          <div className="notice">团队榜对其他成员展示你的团队代号及周期用量、花费汇总；不会显示你的账户名称、余额或凭据。</div>
        </div>
      </section>
    </div>
  </ClientPage>;
}
