"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ArrowUpRight, Download, FileUp, Link2, Play, Plus, Search, Sparkles, Terminal } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { CopyLibraryText } from "@/components/CopyLibraryText";
import { LibraryEditor } from "@/components/LibraryEditor";
import { Modal } from "@/components/Modal";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { librarySharePath, type LibraryEntry, type LibraryFields } from "@/lib/library";
import { parseSkillMarkdown } from "@/lib/skill-package";
import styles from "@/app/(workbench)/discover/discover.module.css";

type Scope = "team" | "mine";
interface LibraryResponse { scope: Scope; entries: LibraryEntry[]; }

const toolPresets = ["全部", "Antigravity", "Claude Code", "Codex", "OpenCode", "Cursor"] as const;

export function SkillCatalog() {
  const [scope, setScope] = useState<Scope>("team");
  const query = useApi<LibraryResponse>(`/api/library?mode=resources&scope=${scope}`, { scope, entries: [] });
  const [search, setSearch] = useState("");
  const [toolFilter, setToolFilter] = useState<string>("全部");
  const [editor, setEditor] = useState<{ entry: LibraryEntry | null; draft?: Partial<LibraryFields> } | null>(null);
  const [demoEntry, setDemoEntry] = useState<LibraryEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const skills = query.data.entries.filter((entry) => entry.kind === "skill");
  const channels = [...new Set(query.data.entries.filter((entry) => entry.kind === "channel").map((entry) => entry.title))].sort();

  const matches = skills.filter((entry) => {
    if (toolFilter !== "全部") {
      const hay = `${entry.tool} ${entry.tags} ${entry.title}`.toLowerCase();
      if (!hay.includes(toolFilter.toLowerCase())) return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [entry.title, entry.task, entry.tool, entry.tags, entry.body, entry.author, entry.version]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  async function write(body: object, success: string, moveToMine = false) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiRequest("/api/library", { method: "POST", body: JSON.stringify(body) });
      setEditor(null);
      setMessage(success);
      if (moveToMine && scope !== "mine") setScope("mine");
      else await query.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败");
    } finally {
      setSaving(false);
    }
  }

  function handleSave(fields: LibraryFields) {
    const editing = editor?.entry;
    void write(
      { action: "save", id: editing?.id, ...fields, kind: "skill" },
      editing ? "Skill 已更新" : "Skill 已存为私有，可在「我的 Skill」发布给团队",
      !editing,
    );
  }

  async function handleFileImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 200_000) {
      setError("导入的 Markdown 文件不能超过 200 KB");
      return;
    }
    try {
      const raw = await file.text();
      const parsed = parseSkillMarkdown(raw, file.name);
      setError("");
      setEditor({
        entry: null,
        draft: {
          kind: "skill",
          title: parsed.title,
          task: parsed.task,
          tags: parsed.tags,
          version: parsed.version,
          license: parsed.license,
          tool: parsed.tool,
          body: parsed.body,
        },
      });
    } catch {
      setError("无法读取所选文件，请确认为 UTF-8 编码的 Markdown 文件");
    }
  }

  async function copyShareLink(path: string) {
    const url = new URL(path, window.location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      setMessage("已复制团队分享链接，成员登录后可直接查看。");
    } catch {
      setMessage(`分享链接：${url.href}`);
    }
  }

  return (
    <div className={styles.pageStack}>
      <WorkspaceHeader area="discover">
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.markdown,text/markdown,text/plain"
          style={{ display: "none" }}
          onChange={(e) => void handleFileImport(e)}
        />
        <button type="button" className="button" onClick={() => fileInputRef.current?.click()}>
          <FileUp size={15} aria-hidden="true" />
          导入 SKILL.md
        </button>
        <button type="button" className="button primary" onClick={() => { setError(""); setEditor({ entry: null }); }}>
          <Plus size={15} aria-hidden="true" />
          新建 Skill
        </button>
      </WorkspaceHeader>

      <section className={styles.leadBar} aria-label="Skill 仓库说明">
        <div className={styles.leadCopy}>
          <h2>可直接安装的 Skill 仓库</h2>
          <p>支持粘贴或导入本地 <code>SKILL.md</code>，打包下载 <code>.zip</code> 解压后即可放入 <code>~/.agents/skills/</code>、<code>.claude/skills/</code> 或 <code>.codex/skills/</code> 使用。</p>
        </div>
        <div className={styles.leadActions}>
          <span className="tag cyan"><Sparkles size={13} aria-hidden="true" />共 {skills.length} 个 Skill</span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <div className="ledger-controls" role="group" aria-label="Skill 范围">
          <button type="button" aria-pressed={scope === "team"} onClick={() => { setScope("team"); setMessage(""); }}>团队共享</button>
          <button type="button" aria-pressed={scope === "mine"} onClick={() => { setScope("mine"); setMessage(""); }}>我的 Skill</button>
        </div>
        <div className={styles.chipRow} role="group" aria-label="按工具筛选">
          {toolPresets.map((tool) => (
            <button key={tool} type="button" className={styles.chipBtn} aria-pressed={toolFilter === tool} onClick={() => setToolFilter(tool)}>
              {tool}
            </button>
          ))}
        </div>
        <div className="library-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={search}
            aria-label="搜索 Skill"
            placeholder="搜索 Skill 名称、用途、标签或正文"
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {(query.error || (!editor && error)) && <p className="notice" role="alert">{query.error || error}</p>}
      {message && <p className="secondary-text" role="status">{message}</p>}

      {!matches.length && !query.error && (
        <div className={styles.card}>
          <p className="empty">
            {query.loading
              ? "正在读取 Skill 仓库…"
              : search || toolFilter !== "全部"
                ? "没有匹配的 Skill，试试放宽筛选条件。"
                : scope === "team"
                  ? "团队还没有发布 Skill。点击右上角「导入 SKILL.md」或「新建 Skill」添加第一个吧。"
                  : "你还没有保存任何 Skill。"}
          </p>
        </div>
      )}

      {matches.length > 0 && (
        <div className={styles.cardGrid}>
          {matches.map((entry) => {
            const sharePath = entry.publishedAt && librarySharePath(entry.id);
            const tags = entry.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean);
            return (
              <article key={entry.id} className={styles.itemCard} aria-label={entry.title} data-ag-spotlight="">
                <div>
                  <h3 className={styles.itemTitle}>
                    {sharePath ? <a href={sharePath}>{entry.title}</a> : entry.title}
                  </h3>
                  <div className={styles.metaRow} style={{ marginTop: 6 }}>
                    {entry.tool && <span className="tag cyan">{entry.tool}</span>}
                    {(entry.promptExample || entry.outcome) && <span className="tag cyan">带效果演示</span>}
                    {entry.version && <span className="tag">v{entry.version.replace(/^v/i, "")}</span>}
                    {entry.license && <span className="tag">{entry.license}</span>}
                    <span>{entry.author}</span>
                    {scope === "mine" && <span className="tag">{entry.publishedAt ? "团队可见" : "私有"}</span>}
                  </div>
                </div>

                {entry.task && <p className={styles.itemSummary}>{entry.task}</p>}

                {(entry.promptExample || entry.outcome) && (
                  <div className={styles.skillDemoSnippet}>
                    {entry.promptExample && (
                      <div style={{ color: "var(--forest)" }}>
                        <strong>试着这样说：</strong>
                        {entry.promptExample.length > 84 ? `${entry.promptExample.slice(0, 84)}…` : entry.promptExample}
                      </div>
                    )}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span className="secondary-text" style={{ fontSize: 12.5 }}>
                        点击可预览输入指令与真实产出效果
                      </span>
                      <button
                        type="button"
                        className="button small"
                        data-ag-label="演示"
                        onClick={() => setDemoEntry(entry)}
                      >
                        <Play size={13} aria-hidden="true" />
                        效果演示
                      </button>
                    </div>
                  </div>
                )}

                {tags.length > 0 && (
                  <div className={styles.metaRow}>
                    {tags.map((tag, idx) => <span className="tag" key={`${tag}-${idx}`}>{tag}</span>)}
                  </div>
                )}

                {entry.body && (
                  <details className="library-body">
                    <summary>预览 SKILL.md（{entry.body.length} 字）</summary>
                    <pre className={styles.codePreview} style={{ marginTop: 8 }}>{entry.body}</pre>
                  </details>
                )}

                <div className={styles.cardFooter}>
                  <div className={styles.actionRow}>
                    <a className="button small primary" href={`/api/library/${entry.id}/download`} data-ag-magnetic="0.18" data-ag-label="下载">
                      <Download size={14} aria-hidden="true" />
                      下载 ZIP
                    </a>
                    {entry.body && <CopyLibraryText text={entry.body} label="复制正文" />}
                    {entry.url && (
                      <a className="button small" href={entry.url} target="_blank" rel="noopener noreferrer">
                        源码
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </a>
                    )}
                    {sharePath && (
                      <button type="button" className="button small" onClick={() => void copyShareLink(sharePath)}>
                        <Link2 size={14} aria-hidden="true" />
                        分享
                      </button>
                    )}
                  </div>

                  {entry.editable && (
                    <div className={styles.actionRow}>
                      {!entry.publishedAt && (
                        <button
                          type="button"
                          className="button small"
                          disabled={saving}
                          onClick={() => {
                            if (window.confirm(`发布 Skill“${entry.title}”到团队？请确认内容中不含密钥或敏感信息。`)) {
                              void write({ action: "publish", id: entry.id }, "已发布到团队 Skill 仓库");
                            }
                          }}
                        >
                          发布
                        </button>
                      )}
                      <button type="button" className="button small" disabled={saving} onClick={() => { setError(""); setEditor({ entry }); }}>
                        编辑
                      </button>
                      {entry.publishedAt && (
                        <button type="button" className="button small" disabled={saving} onClick={() => void write({ action: "withdraw", id: entry.id }, "已撤回为私有")}>
                          撤回
                        </button>
                      )}
                      <button
                        type="button"
                        className="button small danger"
                        disabled={saving}
                        onClick={() => {
                          if (window.confirm(`确定删除 Skill“${entry.title}”？`)) {
                            void write({ action: "delete", id: entry.id }, "已删除");
                          }
                        }}
                      >
                        删除
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {demoEntry && (
        <Modal title={`效果演示 · ${demoEntry.title}`} size="wide" onClose={() => setDemoEntry(null)}>
          <div className={styles.skillDemoStage}>
            {demoEntry.task && (
              <p className={styles.itemSummary} style={{ margin: 0 }}>
                <strong>适用场景：</strong>{demoEntry.task}
              </p>
            )}
            {demoEntry.promptExample && (
              <div className={styles.skillDemoBlock}>
                <div className={styles.cardHead} style={{ alignItems: "center" }}>
                  <strong style={{ fontSize: 14 }}>1. 怎么触发（直接这样对 AI 说）</strong>
                  <CopyLibraryText text={demoEntry.promptExample} label="复制触发词" />
                </div>
                <div className={styles.skillDemoPrompt}>{demoEntry.promptExample}</div>
              </div>
            )}
            {demoEntry.outcome && (
              <div className={styles.skillDemoBlock}>
                <strong style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Terminal size={15} style={{ color: "var(--cyan)" }} aria-hidden="true" />
                  2. 启用 Skill 后的实际产出效果
                </strong>
                <pre className={styles.skillDemoOutput}>{demoEntry.outcome}</pre>
              </div>
            )}
            <div className={styles.wizardFooter}>
              <span className="secondary-text" style={{ fontSize: 13 }}>
                下载 ZIP 解压到 <code>~/.agents/skills/</code>、<code>~/.claude/skills/</code> 或 <code>~/.codex/skills/</code> 即可生效
              </span>
              <div className={styles.actionRow}>
                <a className="button small primary" href={`/api/library/${demoEntry.id}/download`}>
                  <Download size={14} aria-hidden="true" />
                  下载 ZIP 安装
                </a>
                <button type="button" className="button small" onClick={() => setDemoEntry(null)}>关闭</button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {editor && (
        <LibraryEditor
          entry={editor.entry}
          initialKind="skill"
          initialDraft={editor.draft}
          lockKind="skill"
          channels={channels}
          busy={saving}
          error={error}
          onClose={() => { if (!saving) setEditor(null); }}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
