"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, Copy, DatabaseBackup, ExternalLink, KeyRound, Save, ShieldCheck } from "lucide-react";
import { ClientPage, apiRequest, useApi } from "@/components/ClientPage";

interface SettingsResponse { settings: Record<string, string>; }

export default function SystemSettingsPage() {
  const { data, loading, refresh } = useApi<SettingsResponse>("/api/settings", { settings: {} });
  const [message, setMessage] = useState("");
  const [interval, setIntervalValue] = useState("");
  const [copied, setCopied] = useState(false);
  const save = async () => { try { await apiRequest("/api/settings", { method: "PATCH", body: JSON.stringify({ syncIntervalMinutes: interval || data.settings.syncIntervalMinutes || "10" }) }); await refresh(); setMessage("设置已保存"); } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); } };
  const backup = async () => { try { const result = await apiRequest<{ file: string }>("/api/backup", { method: "POST" }); setMessage(`备份完成：${result.file}`); } catch (error) { setMessage(error instanceof Error ? error.message : "备份失败"); } };
  const copyCommand = async () => { await navigator.clipboard.writeText("npm run setup"); setCopied(true); window.setTimeout(() => setCopied(false), 1500); };
  return <ClientPage><div className="topbar"><div><div className="eyebrow">System settings</div><h1>高级与系统设置</h1><p className="topbar-copy">本地运行、数据备份和同步策略。</p></div><Link className="button" href="/settings">返回个人设置</Link></div><div className="page-grid"><section className="panel"><div className="panel-header"><div><h2>同步策略</h2><p>Worker 每 5 秒检查手动请求，按这里的周期自动同步中转站。</p></div><ShieldCheck size={20} color="var(--cyan)" /></div><div className="form"><div className="form-row"><div className="field"><label>工作台时区</label><input value={data.settings.timezone || "Asia/Shanghai"} readOnly /></div><div className="field"><label>自动同步间隔（分钟）</label><input type="number" min="1" max="1440" value={interval || data.settings.syncIntervalMinutes || "10"} onChange={(event) => setIntervalValue(event.target.value)} /></div></div><div className="notice">当前配置：{loading ? "读取中" : `${data.settings.timezone || "Asia/Shanghai"} · 每 ${data.settings.syncIntervalMinutes || "10"} 分钟`}。时区和密钥基础配置通过 `.env.local` 管理。</div><div className="form-actions"><button className="button primary" onClick={() => void save()}><Save size={14} />保存同步设置</button></div></div></section><section className="panel"><div className="panel-header"><div><h2>凭据保护</h2><p>中转站凭据只保存 AES-256-GCM 密文，浏览器永远不会读取完整 Key。</p></div><KeyRound size={20} color="var(--amber)" /></div><div className="form"><div className="notice"><strong>主密钥由环境变量管理。</strong><br />首次运行 <code>npm run setup</code> 会安全生成 `.env.local` 和本地密钥。更换机器时必须同时恢复 `.env.local`，否则数据库中的中转站凭据无法解密。</div><div className="form-actions"><button className="button" onClick={() => void copyCommand()}><Copy size={14} />{copied ? "已复制" : "复制生成命令"}</button><a className="button" href="/.env.example" target="_blank" rel="noreferrer"><ExternalLink size={14} />查看配置模板</a></div></div></section><section className="panel"><div className="panel-header"><div><h2>备份与数据</h2><p>SQLite 热备份保留最近 14 份，备份文件不纳入 Git。</p></div><Archive size={20} color="var(--green)" /></div><div className="form"><div className="form-actions" style={{ justifyContent: "flex-start" }}><button className="button primary" onClick={() => void backup()}><DatabaseBackup size={14} />立即备份数据库</button><span className="secondary">默认目录：`./backups/`</span></div></div></section></div>{message && <button className="toast" onClick={() => setMessage("")}>{message}</button>}</ClientPage>;
}
