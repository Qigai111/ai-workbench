"use client";

import { useState, type FormEvent } from "react";
import { LockKeyhole, Save, Settings2, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClientPage, apiRequest, useApi } from "@/components/ClientPage";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

interface ProfileResponse {
  profile: { username: string; teamAlias: string };
  workspace: { accounts: number; subscriptions: number; activeTasks: number };
}

function CredentialsForm({ username }: { username: string }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(event.currentTarget);
    const nextUsername = String(values.get("username") ?? "").trim().toLowerCase();
    const currentPassword = String(values.get("currentPassword") ?? "");
    const newPassword = String(values.get("newPassword") ?? "");
    if (newPassword !== values.get("confirmPassword")) {
      setError("两次输入的新密码不一致");
      return;
    }
    if (nextUsername === username && !newPassword) {
      setError("请更改登录名或填写新密码");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await apiRequest("/api/auth/credentials", {
        method: "POST",
        body: JSON.stringify({ username: nextUsername, currentPassword, newPassword: newPassword || undefined }),
      });
      window.location.replace("/login?updated=1");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存登录信息失败");
      setSaving(false);
    }
  }

  return <form className="form" method="post" action="/api/auth/credentials" onSubmit={save}>
    <div className="field"><label htmlFor="login-name">登录名</label><input id="login-name" name="username" defaultValue={username} autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={40} /></div>
    <div className="field"><label htmlFor="current-password">当前密码</label><input id="current-password" name="currentPassword" type="password" autoComplete="current-password" required maxLength={MAX_PASSWORD_LENGTH} /></div>
    <div className="form-row">
      <div className="field"><label htmlFor="new-password">新密码</label><input id="new-password" name="newPassword" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} aria-describedby="password-hint" /></div>
      <div className="field"><label htmlFor="confirm-password">确认新密码</label><input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} /></div>
    </div>
    <p className="profile-hint" id="password-hint">新密码须为 {MIN_PASSWORD_LENGTH}–{MAX_PASSWORD_LENGTH} 个字符，只改登录名时留空。保存后需重新登录。</p>
    {error && <div className="notice" role="alert">{error}</div>}
    <div className="form-actions"><button className="button primary" disabled={saving}><Save size={15} aria-hidden="true" />{saving ? "保存中" : "保存登录信息"}</button></div>
  </form>;
}

export default function SettingsPage() {
  const router = useRouter();
  const { data, setData, error } = useApi<ProfileResponse>("/api/profile", {
    profile: { username: "", teamAlias: "" },
    workspace: { accounts: 0, subscriptions: 0, activeTasks: 0 },
  });
  const [alias, setAlias] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const currentAlias = alias ?? data.profile.teamAlias;

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      const { profile } = await apiRequest<Pick<ProfileResponse, "profile">>("/api/profile", { method: "PATCH", body: JSON.stringify({ teamAlias: currentAlias }) });
      setData((previous) => ({ ...previous, profile }));
      setAlias(null);
      router.refresh();
      setMessage("个人资料已保存，团队榜会显示新的代号。");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "保存个人资料失败");
    } finally {
      setSaving(false);
    }
  };

  return <ClientPage>
    <div className="topbar">
      <div><div className="eyebrow">PROFILE & WORKSPACE</div><h1>个人设置</h1><p className="topbar-copy">调整团队身份，并查看当前工作区和登录保护。</p></div>
    </div>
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
        <div className="panel-header"><div><h2 id="workspace-heading">我的工作区</h2><p>只有你能管理此工作区的 AI 账户、订阅和任务。</p></div><ShieldCheck size={21} aria-hidden="true" /></div>
        <dl className="workspace-stats">
          <div><dt>AI 账户</dt><dd>{data.workspace.accounts}</dd></div>
          <div><dt>已记录订阅</dt><dd>{data.workspace.subscriptions}</dd></div>
          <div><dt>启用任务</dt><dd>{data.workspace.activeTasks}</dd></div>
        </dl>
      </section>
      <section className="panel" aria-labelledby="security-heading">
        <div className="panel-header"><h2 id="security-heading">登录与安全</h2><LockKeyhole size={21} aria-hidden="true" /></div>
        {data.profile.username && <CredentialsForm key={data.profile.username} username={data.profile.username} />}
        <div className="form">
          <div className="profile-security-row"><span>会话策略</span><strong>7 天，退出即撤销</strong></div>
          <div className="notice">可在顶栏点击「切换账号」退出并登录其他用户。忘记密码时联系管理员重设；重设会立即撤销旧会话。</div>
          <div className="notice">团队榜对其他成员展示你的团队代号及周期用量、花费汇总；不会显示你的账户名称、余额或凭据。</div>
          <div className="form-actions"><Link className="button" href="/settings/system"><Settings2 size={15} aria-hidden="true" />高级与系统设置</Link><Link className="button" href="/ai">管理 AI 账户</Link></div>
        </div>
      </section>
      {message && <button className="toast" role="status" onClick={() => setMessage("")}>{message}</button>}
    </div>
  </ClientPage>;
}
