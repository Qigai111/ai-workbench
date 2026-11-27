"use client";

import { useState } from "react";
import { Link2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { LibraryEditor } from "@/components/LibraryEditor";
import { EntryByline, EntryCopyAction, EntrySource, LibraryEntryContent } from "@/components/LibraryEntryContent";
import { entryMatches, kindsFor, librarySharePath, searchFields, type LibraryEntry, type LibraryFields, type LibraryKind, type LibraryMode, type SearchField } from "@/lib/library";

type Scope = "team" | "mine";
interface LibraryResponse { scope: Scope; entries: LibraryEntry[]; }

export function LibraryPage({ mode }: { mode: LibraryMode }) {
  const information = mode === "information";
  const kinds = kindsFor(mode);
  const [scope, setScope] = useState<Scope>("team");
  const query = useApi<LibraryResponse>(`/api/library?mode=${mode}&scope=${scope}`, { scope, entries: [] });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<LibraryKind | "">("");
  const [field, setField] = useState<SearchField>("all");
  const [editor, setEditor] = useState<LibraryEntry | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const editing = editor === "new" ? null : editor;
  const matches = query.data.entries.filter((entry) => entryMatches(entry, filter, search, field));
  const filtered = Boolean(search.trim() || filter);

  function clearFilters() { setSearch(""); setFilter(""); setField("all"); }

  function open(entry: LibraryEntry | "new") {
    setError("");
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
      if (moveToMine) clearFilters();
      if (moveToMine && scope !== "mine") setScope("mine");
      else await query.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "操作失败"); }
    finally { setSaving(false); }
  }

  function submit(fields: LibraryFields) {
    void write({ action: "save", id: editing?.id, ...fields }, editing ? "已保存" : "已存为私有", !editing);
  }

  async function copyShareLink(path: string) {
    const url = new URL(path, window.location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      setMessage(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
        ? "已复制本机链接。通过 SSH 访问的同事需要先在自己的电脑建立同端口的隧道。" : "已复制团队链接。成员登录后可查看。");
    }
    catch { setMessage("可从条目的「查看分享」复制链接地址。"); }
  }

  return <>
    <div className="topbar"><div><h1>{information ? "信息中心" : "团队 AI 资源库"}</h1><p className="topbar-copy">{information ? "团队公告、模型与套餐变动、服务状态" : "查找同事分享的案例、操作指南、AI 渠道和可复用资料。"}</p></div>
      <button className="button primary" onClick={() => open("new")}><Plus size={15} aria-hidden="true" />{information ? "新建信息" : "添加资源"}</button></div>
    <div className="library-toolbar">
      <div className="filters" role="group" aria-label="可见范围">{(["team", "mine"] as const).map((value) => <button type="button" key={value} className={`filter${scope === value ? " active" : ""}`} aria-pressed={scope === value} onClick={() => { setScope(value); setError(""); setMessage(""); }}>{value === "team" ? "团队共享" : "我的条目"}</button>)}</div>
      {!information && <div className="field"><select aria-label="搜索范围" value={field} onChange={(event) => setField(event.target.value as SearchField)}>{Object.entries(searchFields).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>}
      <div className="field library-search"><Search size={15} aria-hidden="true" /><input type="search" value={search} aria-label="搜索条目" placeholder={field === "all" ? "搜索标题、内容或标签" : `搜索${searchFields[field]}`} onChange={(event) => setSearch(event.target.value)} /></div>
      {(filtered || field !== "all") && <button className="button small" onClick={clearFilters}>清除筛选</button>}
    </div>
    <div className="filters library-kinds" role="group" aria-label="筛选类型">{Object.entries({ "": "全部类型", ...kinds }).map(([key, label]) =>
      <button className={`filter${filter === key ? " active" : ""}`} type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key as typeof filter)}>{label}</button>)}</div>
    {(query.error || (!editor && error)) && <p className="notice page-error" role="alert">{query.error || error}</p>}
    {message && <p className="library-feedback secondary" role="status">{message}</p>}
    {!query.loading && !query.error && filtered && <p className="library-feedback secondary" role="status">找到 {matches.length} 个条目</p>}
    {!matches.length && !query.error && !filtered && <p className="empty">{query.loading ? "正在读取…" : scope === "team" ? "暂无团队发布。保存自己的条目后，可在「我的条目」发布。" : "你还没有条目"}</p>}
    <div className="library-grid">
      {matches.map((entry) => {
        const sharePath = entry.publishedAt && librarySharePath(entry.id);
        return <article key={entry.id} className="library-entry" aria-label={entry.title}>
        <EntryByline entry={entry} mine={scope === "mine"} />
        <h2>{entry.title}</h2>
        {entry.task && <p className="secondary-text">{entry.task}</p>}
        {(entry.body || entry.task || entry.tool || entry.model || entry.channel || entry.version || entry.license) && <details className="library-body" open={information || undefined}><summary>{entry.kind === "skill" ? "预览 Skill" : "查看内容"}</summary><LibraryEntryContent entry={entry} /></details>}
        {entry.tags && <div className="library-meta">{entry.tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean).map((tag, index) => <span className="tag" key={`${tag}:${index}`}>{tag}</span>)}</div>}
        <div className="library-actions">
          <EntrySource entry={entry} />
          <EntryCopyAction entry={entry} />
          {sharePath && <><a className="button small" href={sharePath}>查看分享</a><button type="button" className="button small" onClick={() => void copyShareLink(sharePath)}><Link2 size={14} aria-hidden="true" />复制团队链接</button></>}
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
      </article>; })}
    </div>
    {editor && <LibraryEditor mode={mode} entry={editing} initialKind={filter || (information ? "notice" : "link")} busy={saving} error={error}
      onClose={() => { if (!saving) setEditor(null); }} onSave={submit} />}
  </>;
}
