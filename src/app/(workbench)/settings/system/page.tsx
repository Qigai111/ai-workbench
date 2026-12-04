"use client";

import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { useState, type FormEvent } from "react";
import { Archive, Copy, DatabaseBackup, ExternalLink, KeyRound, Save, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";

interface SettingsResponse { settings: Record<string, string>; }

interface SiteAiStatusResponse {
  configured: boolean;
  enabled: boolean;
  isAdmin: boolean;
  dailyUserLimit: number;
  usedToday: number;
  remainingToday: number;
  adminConfig?: {
    source: "db" | "env" | "none";
    baseUrl: string;
    model: string;
    apiKeyHint: string;
    hasApiKey: boolean;
    dailyUserLimit: number;
    enabled: boolean;
    updatedAt: string | null;
  };
}

function SiteAiAdminPanel({
  status,
  onSaved,
}: {
  status: SiteAiStatusResponse;
  onSaved: () => Promise<void>;
}) {
  const cfg = status.adminConfig;
  const [enabled, setEnabled] = useState(cfg?.enabled ?? false);
  const [baseUrl, setBaseUrl] = useState(cfg?.baseUrl ?? "");
  const [model, setModel] = useState(cfg?.model ?? "");
  const [apiKey, setApiKey] = useState("");
  const [dailyLimit, setDailyLimit] = useState(String(cfg?.dailyUserLimit ?? 20));
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [err, setErr] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback("");
    setErr("");
    try {
      await apiRequest("/api/site-ai/config", {
        method: "PATCH",
        body: JSON.stringify({
          enabled,
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          apiKey: apiKey.trim() || undefined,
          dailyUserLimit: Number(dailyLimit) || 20,
        }),
      });
      setApiKey("");
      await onSaved();
      setFeedback("站点 AI 引擎配置已保存。");
    } catch (cause) {
      setErr(cause instanceof Error ? cause.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    if (testing) return;
    setTesting(true);
    setFeedback("");
    setErr("");
    try {
      const result = await apiRequest<{ message: string }>("/api/site-ai/config", {
        method: "POST",
        body: JSON.stringify({
          baseUrl: baseUrl.trim() || undefined,
          model: model.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
        }),
      });
      setFeedback(result.message);
    } catch (cause) {
      setErr(cause instanceof Error ? cause.message : "连通性测试失败");
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="site-ai-heading" style={{ gridColumn: "1 / -1" }}>
      <div className="panel-header">
        <div>
          <h2 id="site-ai-heading">站点 AI 引擎（仅站长可见）</h2>
          <p>仅用于驱动站内功能（AI 选型深度定制、资讯中文精读、一键整理入库、账单体检），不对外开放自由聊天，也不向成员暴露 API Key。</p>
        </div>
        <Sparkles size={20} aria-hidden="true" />
      </div>
      <form className="form" onSubmit={save}>
        <div className="form-row">
          <label className="check-label">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span>启用站点 AI 功能</span>
          </label>
          <span className="secondary-text">
            当前来源：{cfg?.source === "db" ? "后台加密存储" : cfg?.source === "env" ? ".env.local 环境变量" : "尚未配置"}
            {cfg?.apiKeyHint ? ` · 密钥 ${cfg.apiKeyHint}` : ""}
          </span>
        </div>
        <div className="form-row">
          <label className="field">
            OpenAI 兼容接口地址（Base URL）
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="例如 https://api.deepseek.com/v1 或中转站 /v1 地址"
              maxLength={500}
            />
          </label>
          <label className="field">
            模型名称
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="例如 deepseek-chat / gpt-4o-mini / glm-4.5-air"
              maxLength={120}
            />
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            API Key（AES-256-GCM 加密保存）
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={cfg?.hasApiKey ? `已保存（${cfg.apiKeyHint}），留空则保持不变` : "sk-..."}
              autoComplete="new-password"
              maxLength={500}
            />
          </label>
          <label className="field">
            单用户每日调用上限（次/天）
            <input
              type="number"
              min="1"
              max="500"
              step="1"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              required
            />
          </label>
        </div>
        {err && <p className="notice" role="alert">{err}</p>}
        {feedback && <p className="secondary-text" role="status">{feedback}</p>}
        <div className="form-actions">
          <button type="button" className="button" disabled={testing || saving} onClick={() => void testConnection()}>
            <Zap size={14} aria-hidden="true" />
            {testing ? "测试中…" : "测试连通性"}
          </button>
          <button className="button primary" disabled={saving}>
            <Save size={14} aria-hidden="true" />
            {saving ? "保存中…" : "保存站点 AI 配置"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function SystemSettingsPage() {
  const { data, error, refresh } = useApi<SettingsResponse>("/api/settings", { settings: {} });
  const siteAi = useApi<SiteAiStatusResponse | null>("/api/site-ai/config", null);
  const [interval, setIntervalValue] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const configured = data.settings.syncIntervalMinutes;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !interval) return;
    setSaving(true); setMessage(""); setActionError("");
    try {
      await apiRequest("/api/settings", { method: "PATCH", body: JSON.stringify({ syncIntervalMinutes: Number(interval) }) });
      await refresh(); setIntervalValue(null); setMessage("同步间隔已保存。");
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "保存失败"); }
    finally { setSaving(false); }
  }

  async function backup() {
    if (backingUp) return;
    setBackingUp(true); setMessage(""); setActionError("");
    try {
      const result = await apiRequest<{ file: string }>("/api/backup", { method: "POST" });
      setMessage(`已备份当前工作区 · ${result.file}`);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "备份失败"); }
    finally { setBackingUp(false); }
  }

  async function copyCommand() {
    try { await navigator.clipboard.writeText("npm run setup"); setMessage("已复制 npm run setup"); }
    catch { setMessage("请选中 npm run setup 并复制。"); }
  }

  return <>
    <WorkspaceHeader area="settings" />
    {(error || actionError) && <p className="notice page-error" role="alert">{actionError || error}</p>}
    {message && <p className="notice page-error" role="status">{message}</p>}
    <div className="profile-layout">
      <section className="panel"><div className="panel-header"><div><h2>同步策略</h2><p>设置当前工作区的自动同步间隔。Worker 每 5 秒检查手动请求。</p></div><ShieldCheck size={20} aria-hidden="true" /></div>
        <form className="form" onSubmit={save}><div className="form-row">
          <label className="field">工作台时区<input value={data.settings.timezone ?? ""} placeholder="读取中…" readOnly /></label>
          <label className="field">自动同步间隔（分钟）<input type="number" min="1" max="1440" step="1" required disabled={!configured || saving} value={interval ?? configured ?? ""} onChange={(event) => setIntervalValue(event.target.value)} /></label>
        </div><div className="form-actions"><button className="button primary" disabled={!configured || !interval || interval === configured || saving}><Save size={14} />{saving ? "保存中…" : "保存同步设置"}</button></div></form>
      </section>
      {siteAi.data?.isAdmin && (
        <SiteAiAdminPanel
          key={siteAi.data.adminConfig?.updatedAt ?? siteAi.data.adminConfig?.source ?? "init"}
          status={siteAi.data}
          onSaved={async () => { await siteAi.refresh(); }}
        />
      )}
      <section className="panel"><div className="panel-header"><h2>凭据保护</h2><KeyRound size={20} aria-hidden="true" /></div>
        <div className="form"><p className="profile-hint">中转站凭据与站点 AI 密钥均以 AES-256-GCM 加密保存。首次安装时运行 <code>npm run setup</code> 创建主密钥，迁移或恢复时需使用原主密钥。</p>
          <div className="form-actions"><button className="button" onClick={() => void copyCommand()}><Copy size={14} />复制初始化命令</button><a className="button" href="/api/settings/template" target="_blank" rel="noreferrer"><ExternalLink size={14} />查看配置模板</a></div>
        </div>
      </section>
      <section className="panel"><div className="panel-header"><h2>工作区备份</h2><Archive size={20} aria-hidden="true" /></div>
        <div className="form"><p className="profile-hint">手动备份保存在服务器上，当前工作区保留最近 14 份。服务器定时备份单独保留。</p>
          <div className="form-actions"><button className="button primary" disabled={backingUp} onClick={() => void backup()}><DatabaseBackup size={14} />{backingUp ? "正在备份…" : "备份当前工作区"}</button></div>
        </div>
      </section>
    </div>
  </>;
}
