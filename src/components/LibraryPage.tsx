"use client";

import { useState, type FormEvent } from "react";
import { ArrowUpRight, Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import { kindsFor, libraryKinds, type LibraryEntry, type LibraryKind, type LibraryMode } from "@/lib/library";

type Scope = "team" | "mine";
interface LibraryResponse { scope: Scope; entries: LibraryEntry[]; }
const formatDay = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium" });

export function LibraryPage({ mode }: { mode: LibraryMode }) {
  const information = mode === "information";
  const kinds = kindsFor(mode);
  const [scope, setScope] = useState<Scope>("team");
  const query = useApi<LibraryResponse>(`/api/library?mode=${mode}&scope=${scope}`, { scope, entries: [] });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [editor, setEditor] = useState<LibraryEntry | "new" | null>(null);
  const [kind, setKind] = useState<LibraryKind>(information ? "notice" : "link");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const editing = editor === "new" ? null : editor;
  const term = search.trim().toLowerCase();
  const matches = query.data.entries.filter((entry) => (!filter || entry.kind === filter) && (!term ||
    [entry.title, entry.body, entry.tags, entry.author, entry.tool, entry.version, entry.license, entry.url].join(" ").toLowerCase().includes(term)));

  function open(entry: LibraryEntry | "new") {
    setError("");
    setKind(entry === "new" ? information ? "notice" : "link" : entry.kind);
    setEditor(entry);
  }

  async function write(body: object, success: string, moveToMine = false) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiRequest("/api/library", { method: "POST", body: JSON.stringify(body) });
      setEditor(null);
      setMessage(success);
      if (moveToMine) { setSearch(""); setFilter(""); }
      if (moveToMine && scope !== "mine") setScope("mine");
      else await query.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "操作失败"); }
    finally { setSaving(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    void write({ action: "save", id: editing?.id, kind, title: value("title"), body: value("body"), url: value("url"),
      tags: value("tags"), tool: value("tool"), version: value("version"), license: value("license") },
    editing ? "已保存" : "已存为私有", !editing);
  }

  async function copy(body: string) {
    try { await navigator.clipboard.writeText(body); setMessage("已复制内容"); }
    catch { setMessage("无法访问剪贴板，可直接选中复制。"); }
  }

  return <>
    <div className="topbar"><div><h1>{information ? "信息中心" : "AI 资源库"}</h1><p className="topbar-copy">{information ? "团队公告、模型与套餐变动、服务状态" : "链接、提示词、模板和开源 Skill"}</p></div>
      <button className="button primary" onClick={() => open("new")}><Plus size={15} aria-hidden="true" />{information ? "新建信息" : "添加资源"}</button></div>
    <div className="library-toolbar">
      <div className="filters" aria-label="可见范围">{(["team", "mine"] as const).map((value) => <button type="button" key={value} className={`filter${scope === value ? " active" : ""}`} aria-pressed={scope === value} onClick={() => { setScope(value); setError(""); }}>{value === "team" ? "团队公开" : "我的条目"}</button>)}</div>
      <div className="field library-search"><Search size={15} aria-hidden="true" /><input type="search" value={search} aria-label="搜索标题、内容或标签" placeholder="搜索标题、内容或标签" onChange={(event) => setSearch(event.target.value)} /></div>
      <div className="field"><select aria-label="筛选类型" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">全部类型</option>{Object.entries(kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></div>
      {(term || filter) && <button className="button small" onClick={() => { setSearch(""); setFilter(""); }}>清除筛选</button>}
    </div>
    {(query.error || (!editor && error)) && <p className="notice page-error" role="alert">{query.error || error}</p>}
    {message && <p className="library-feedback secondary" role="status">{message}</p>}
    {!query.loading && !query.error && (term || filter) && <p className="library-feedback secondary" role="status">找到 {matches.length} 个条目</p>}
    {!matches.length && !query.error && !(term || filter) && <p className="empty">{query.loading ? "正在读取…" : scope === "team" ? "暂无团队发布" : "你还没有条目"}</p>}
    <div className="library-grid">
      {matches.map((entry) => <article key={entry.id} className="library-entry" aria-label={entry.title}>
        <div className="library-meta"><span className="tag">{libraryKinds[entry.kind]}</span><span>{entry.author} · {formatDay.format(new Date(entry.publishedAt ?? entry.updatedAt))}</span>{scope === "mine" && <span className="tag">{entry.publishedAt ? "团队可见" : "私有"}</span>}</div>
        <h2>{entry.title}</h2>
        {[entry.tool, entry.version, entry.license].some(Boolean) && <p className="secondary wrapping">{[entry.tool, entry.version && `版本 ${entry.version}`, entry.license && `许可证 ${entry.license}`].filter(Boolean).join(" · ")}</p>}
        {entry.body && <details className="library-body" open={information || undefined}><summary>{entry.kind === "skill" ? "预览 SKILL.md" : "查看内容"}</summary><div>{entry.body}</div></details>}
        {entry.tags && <div className="library-meta">{entry.tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean).map((tag, index) => <span className="tag" key={`${tag}:${index}`}>{tag}</span>)}</div>}
        <div className="library-actions">
          {entry.url && <a className="button small" href={entry.url} target="_blank" rel="noopener noreferrer">{entry.kind === "skill" ? "打开源码" : information ? "查看来源" : "打开链接"}<ArrowUpRight size={14} aria-hidden="true" /></a>}
          {(entry.kind === "prompt" || entry.kind === "template" || entry.kind === "skill") && entry.body && <button type="button" className="button small" onClick={() => void copy(entry.body)}><Copy size={14} aria-hidden="true" />复制内容</button>}
          {entry.editable && <>
            <button type="button" className="button small" aria-label={`编辑 ${entry.title}`} title="编辑" onClick={() => open(entry)}><Pencil size={14} aria-hidden="true" /></button>
            <button type="button" className="button small" disabled={saving} onClick={() => {
              if (entry.publishedAt || window.confirm(`发布“${entry.title}”？所有已登录的团队成员都能查看，请确认内容中没有账号、密钥或私人信息。`)) {
                void write({ action: entry.publishedAt ? "withdraw" : "publish", id: entry.id }, entry.publishedAt ? "已撤回，条目仅自己可见" : "已发布到团队");
              }
            }}>{entry.publishedAt ? "撤回" : "发布到团队"}</button>
            <button type="button" className="button small danger" disabled={saving} aria-label={`删除 ${entry.title}`} title="删除" onClick={() => { if (window.confirm(`删除“${entry.title}”？`)) void write({ action: "delete", id: entry.id }, "已删除"); }}><Trash2 size={14} aria-hidden="true" /></button>
          </>}
        </div>
      </article>)}
    </div>
    {editor && <Modal title={editing ? "编辑条目" : information ? "新建信息" : "添加资源"} onClose={() => { if (!saving) setEditor(null); }}>
      <form className="form" onSubmit={submit}>
        <div className="form-row"><div className="field"><label htmlFor="entry-kind">类型</label><select id="entry-kind" value={kind} onChange={(event) => setKind(event.target.value as LibraryKind)}>{Object.entries(kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></div>
          <label className="field">标题<input name="title" defaultValue={editing?.title} maxLength={120} required /></label></div>
        <label className="field">{kind === "skill" ? "源码地址" : "来源链接"}<input name="url" type="url" defaultValue={editing?.url} maxLength={1000} required={kind === "link" || kind === "skill"} /></label>
        <label className="field">{kind === "skill" ? "SKILL.md 或摘要（可选）" : kind === "link" ? "说明（可选）" : "内容"}<textarea name="body" rows={6} defaultValue={editing?.body} maxLength={20_000} required={kind !== "link" && kind !== "skill"} /></label>
        {kind === "skill" && <><div className="form-row"><label className="field">适用工具<input name="tool" defaultValue={editing?.tool} maxLength={100} /></label><label className="field">版本<input name="version" defaultValue={editing?.version} maxLength={60} /></label></div><label className="field">许可证<input name="license" defaultValue={editing?.license} maxLength={100} placeholder="例如 MIT" /></label></>}
        <label className="field">标签<input name="tags" defaultValue={editing?.tags} maxLength={160} placeholder="例如 编程，文档" /></label>
        {error && <p className="notice page-error" role="alert">{error}</p>}
        <div className="form-actions"><button className="button primary" disabled={saving}>{editing?.publishedAt ? "保存到团队" : "保存私有"}</button></div>
      </form>
    </Modal>}
  </>;
}
