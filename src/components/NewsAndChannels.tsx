"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Pin, Plus, RefreshCw, Rss, Search, Settings2, Sparkles, Trash2 } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { LibraryEditor } from "@/components/LibraryEditor";
import { Modal } from "@/components/Modal";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import type { NewsItem, NewsSource } from "@/db/news";
import { librarySharePath, type LibraryEntry, type LibraryFields } from "@/lib/library";
import styles from "@/app/(workbench)/discover/discover.module.css";

type Tab = "model_release" | "tech_news" | "channels";

interface NewsResponse {
  items: NewsItem[];
  isAdmin: boolean;
  aiEnabled: boolean;
  stats: { totalSources: number; failedSources: number; lastOkAt: string | null };
  sources?: NewsSource[];
}

interface LibraryResponse {
  scope: "team" | "mine";
  entries: LibraryEntry[];
}

const timeFmt = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function formatTime(iso: string | null): string {
  if (!iso) return "尚未同步";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return timeFmt.format(new Date(ms));
}

export function NewsAndChannels() {
  const params = useSearchParams();
  const initialTab = params.get("tab") === "channels"
    ? "channels"
    : params.get("tab") === "tech_news"
      ? "tech_news"
      : "model_release";

  const [tab, setTab] = useState<Tab>(initialTab);
  const [search, setSearch] = useState("");
  const [channelScope, setChannelScope] = useState<"team" | "mine">("team");

  const newsQuery = useApi<NewsResponse>("/api/news?category=all&limit=80", {
    items: [],
    isAdmin: false,
    aiEnabled: false,
    stats: { totalSources: 0, failedSources: 0, lastOkAt: null },
  });
  const libQuery = useApi<LibraryResponse>(`/api/library?mode=resources&scope=${channelScope}`, {
    scope: channelScope,
    entries: [],
  });

  const [syncing, setSyncing] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [sourceSaving, setSourceSaving] = useState(false);
  const [sourceError, setSourceError] = useState("");

  const [channelEditor, setChannelEditor] = useState<LibraryEntry | "new" | null>(null);
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelError, setChannelError] = useState("");
  const [message, setMessage] = useState("");

  const q = search.trim().toLowerCase();
  const filteredNews = newsQuery.data.items.filter((item) => {
    if (tab !== "model_release" && tab !== "tech_news") return false;
    if (item.category !== tab) return false;
    if (!q) return true;
    return [item.title, item.titleZh, item.aiSummary, item.rawExcerpt, item.aiTags, item.sourceName]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const allChannels = libQuery.data.entries.filter((e) => e.kind === "channel");
  const filteredChannels = allChannels.filter((entry) => {
    if (!q) return true;
    return [entry.title, entry.task, entry.model, entry.pricing, entry.region, entry.tags, entry.body, entry.author]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  async function triggerSync() {
    if (syncing) return;
    setSyncing(true);
    setMessage("");
    try {
      const res = await apiRequest<{
        summary: { sourcesSucceeded: number; sourcesFailed: number; insertedItems: number; summarizedItems: number };
      }>("/api/news", { method: "POST", body: JSON.stringify({ action: "sync" }) });
      await newsQuery.refresh();
      const s = res.summary;
      setMessage(
        `同步完成：成功 ${s.sourcesSucceeded} 个源${s.sourcesFailed ? `（${s.sourcesFailed} 个失败，可在订阅源管理查看详情）` : ""}，新增 ${s.insertedItems} 条，AI 精读 ${s.summarizedItems} 条。`,
      );
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "抓取失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handlePin(item: NewsItem) {
    try {
      await apiRequest("/api/news", {
        method: "POST",
        body: JSON.stringify({ action: "pin", id: item.id, pinned: !item.pinned }),
      });
      await newsQuery.refresh();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "操作失败");
    }
  }

  async function handleDeleteNews(item: NewsItem) {
    if (!window.confirm(`删除资讯“${item.titleZh || item.title}”？`)) return;
    try {
      await apiRequest("/api/news", {
        method: "POST",
        body: JSON.stringify({ action: "delete", id: item.id }),
      });
      await newsQuery.refresh();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "删除失败");
    }
  }

  async function handleAddSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sourceSaving) return;
    const form = new FormData(event.currentTarget);
    const formEl = event.currentTarget;
    setSourceSaving(true);
    setSourceError("");
    try {
      await apiRequest("/api/news/sources", {
        method: "POST",
        body: JSON.stringify({
          action: "add",
          name: String(form.get("name") ?? "").trim(),
          category: String(form.get("category") ?? "model_release"),
          url: String(form.get("url") ?? "").trim(),
        }),
      });
      formEl.reset();
      await newsQuery.refresh();
    } catch (cause) {
      setSourceError(cause instanceof Error ? cause.message : "添加订阅源失败");
    } finally {
      setSourceSaving(false);
    }
  }

  async function handleToggleSource(source: NewsSource) {
    setSourceSaving(true);
    setSourceError("");
    try {
      await apiRequest("/api/news/sources", {
        method: "POST",
        body: JSON.stringify({ action: "toggle", id: source.id, enabled: !source.enabled }),
      });
      await newsQuery.refresh();
    } catch (cause) {
      setSourceError(cause instanceof Error ? cause.message : "更新失败");
    } finally {
      setSourceSaving(false);
    }
  }

  async function handleDeleteSource(source: NewsSource) {
    if (!window.confirm(`删除订阅源“${source.name}”及其已抓取条目？`)) return;
    setSourceSaving(true);
    setSourceError("");
    try {
      await apiRequest("/api/news/sources", {
        method: "POST",
        body: JSON.stringify({ action: "delete", id: source.id }),
      });
      await newsQuery.refresh();
    } catch (cause) {
      setSourceError(cause instanceof Error ? cause.message : "删除失败");
    } finally {
      setSourceSaving(false);
    }
  }

  async function writeChannel(body: object, success: string, moveToMine = false) {
    setChannelSaving(true);
    setChannelError("");
    setMessage("");
    try {
      await apiRequest("/api/library", { method: "POST", body: JSON.stringify(body) });
      setChannelEditor(null);
      setMessage(success);
      if (moveToMine && channelScope !== "mine") setChannelScope("mine");
      else await libQuery.refresh();
    } catch (cause) {
      setChannelError(cause instanceof Error ? cause.message : "保存失败");
    } finally {
      setChannelSaving(false);
    }
  }

  function handleSaveChannel(fields: LibraryFields) {
    const editing = channelEditor === "new" ? null : channelEditor;
    void writeChannel(
      { action: "save", id: editing?.id, ...fields, kind: "channel" },
      editing ? "渠道信息已更新" : "已存为私有渠道，可在「我的渠道」发布到团队",
      !editing,
    );
  }

  return (
    <div className={styles.pageStack}>
      <WorkspaceHeader area="discover">
        {newsQuery.data.isAdmin && tab !== "channels" && (
          <>
            <button type="button" className="button" onClick={() => setShowSources(true)}>
              <Settings2 size={15} aria-hidden="true" />
              管理订阅源
            </button>
            <button type="button" className="button primary" disabled={syncing} onClick={() => void triggerSync()}>
              <RefreshCw size={15} className={syncing ? "sync-spinner" : undefined} aria-hidden="true" />
              {syncing ? "正在抓取与精读…" : "立即同步资讯"}
            </button>
          </>
        )}
        {tab === "channels" && (
          <button type="button" className="button primary" onClick={() => { setChannelError(""); setChannelEditor("new"); }}>
            <Plus size={15} aria-hidden="true" />
            新增便宜渠道
          </button>
        )}
      </WorkspaceHeader>

      <section className={styles.leadBar} aria-label="资讯与渠道简介">
        <div className={styles.leadCopy}>
          <h2>AI 资讯速递 & 便宜订阅渠道</h2>
          <p>
            大模型发布与科技新闻由后台 Worker 定时从官方 RSS / GitHub Releases 抓取
            {newsQuery.data.aiEnabled ? "，并由站点 AI 自动生成中文要点" : "（站长配置站点 AI 后可自动生成中文精读）"}
            ；便宜订阅渠道由团队人工核验录入，避免踩坑。
          </p>
        </div>
        <div className={styles.leadActions}>
          <span className="tag"><Rss size={13} aria-hidden="true" />{newsQuery.data.stats.totalSources} 个启用源</span>
          <span className="tag">最近同步 {formatTime(newsQuery.data.stats.lastOkAt)}</span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <div className="ledger-controls" role="group" aria-label="栏目切换">
          <button type="button" aria-pressed={tab === "model_release"} onClick={() => setTab("model_release")}>大模型与工具发布</button>
          <button type="button" aria-pressed={tab === "tech_news"} onClick={() => setTab("tech_news")}>科技与 AI 新闻</button>
          <button type="button" aria-pressed={tab === "channels"} onClick={() => setTab("channels")}>便宜订阅渠道</button>
        </div>

        {tab === "channels" && (
          <div className="ledger-controls" role="group" aria-label="渠道范围">
            <button type="button" aria-pressed={channelScope === "team"} onClick={() => setChannelScope("team")}>团队精选</button>
            <button type="button" aria-pressed={channelScope === "mine"} onClick={() => setChannelScope("mine")}>我的渠道</button>
          </div>
        )}

        <div className="library-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={search}
            aria-label="搜索资讯或渠道"
            placeholder={tab === "channels" ? "搜索渠道名、价格、地区条件或模型" : "搜索模型名称、关键词或来源"}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {message && <p className="secondary-text" role="status">{message}</p>}
      {(newsQuery.error || libQuery.error) && <p className="notice" role="alert">{newsQuery.error || libQuery.error}</p>}

      {tab !== "channels" && (
        <section className={styles.newsList} aria-label={tab === "model_release" ? "大模型发布列表" : "科技与 AI 新闻列表"}>
          {!filteredNews.length && (
            <div className={styles.card}>
              <p className="empty">
                {newsQuery.loading
                  ? "正在加载资讯…"
                  : q
                    ? "没有匹配的资讯条目。"
                    : newsQuery.data.isAdmin
                      ? "暂无资讯记录。可点击右上角「立即同步资讯」马上拉取一轮，或等待后台 Worker 自动抓取。"
                      : "暂无资讯记录，等待后台 Worker 定时同步或站长手动刷新。"}
              </p>
            </div>
          )}

          {filteredNews.map((item) => {
            const tags = item.aiTags.split(/[,，]/).map((t) => t.trim()).filter(Boolean);
            const displayTitle = item.titleZh || item.title;
            const summary = item.aiSummary || item.rawExcerpt;
            return (
              <article key={item.id} className={styles.newsRow}>
                <div className={styles.newsHead}>
                  <div>
                    <div className={styles.metaRow} style={{ marginBottom: 6 }}>
                      {item.pinned && <span className="tag warn">置顶</span>}
                      <span className="tag cyan">{item.sourceName}</span>
                      <time dateTime={item.publishedAt}>{formatTime(item.publishedAt)}</time>
                      {item.aiStatus === "done" && (
                        <span className="tag"><Sparkles size={12} aria-hidden="true" />AI 精读</span>
                      )}
                    </div>
                    <h3 className={styles.itemTitle}>
                      <a href={item.url} target="_blank" rel="noopener noreferrer">
                        {displayTitle} <ArrowUpRight size={14} style={{ display: "inline", verticalAlign: "-2px" }} aria-hidden="true" />
                      </a>
                    </h3>
                    {item.titleZh && item.titleZh !== item.title && (
                      <p className={styles.itemMuted} style={{ marginTop: 3 }}>{item.title}</p>
                    )}
                  </div>
                  {newsQuery.data.isAdmin && (
                    <div className={styles.actionRow}>
                      <button type="button" className="button small" onClick={() => void handlePin(item)}>
                        <Pin size={13} aria-hidden="true" />
                        {item.pinned ? "取消置顶" : "置顶"}
                      </button>
                      <button type="button" className="button small danger" onClick={() => void handleDeleteNews(item)}>
                        <Trash2 size={13} aria-hidden="true" />
                        删除
                      </button>
                    </div>
                  )}
                </div>

                {summary && <p className={styles.itemSummary}>{summary}</p>}

                {tags.length > 0 && (
                  <div className={styles.metaRow}>
                    {tags.map((tag, idx) => <span className="tag" key={`${tag}-${idx}`}>{tag}</span>)}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {tab === "channels" && (
        <>
          {!filteredChannels.length && (
            <div className={styles.card}>
              <p className="empty">
                {libQuery.loading
                  ? "正在加载渠道列表…"
                  : q
                    ? "没有匹配的渠道。"
                    : "暂无便宜订阅渠道。点击右上角「新增便宜渠道」记录验证过的靠谱优惠与中转站（支持粘贴说明后由 AI 一键整理）。"}
              </p>
            </div>
          )}

          {filteredChannels.length > 0 && (
            <div className={styles.cardGrid}>
              {filteredChannels.map((entry) => {
                const sharePath = entry.publishedAt && librarySharePath(entry.id);
                const tags = entry.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean);
                return (
                  <article key={entry.id} className={styles.itemCard}>
                    <div>
                      <h3 className={styles.itemTitle}>
                        {sharePath ? <a href={sharePath}>{entry.title}</a> : entry.title}
                      </h3>
                      <div className={styles.metaRow} style={{ marginTop: 6 }}>
                        {entry.pricing && <span className="tag cyan">{entry.pricing}</span>}
                        {entry.region && <span className="tag">{entry.region}</span>}
                        {entry.model && <span className="tag">{entry.model}</span>}
                        {channelScope === "mine" && <span className="tag">{entry.publishedAt ? "团队可见" : "私有"}</span>}
                      </div>
                    </div>

                    {entry.task && <p className={styles.itemSummary}>{entry.task}</p>}
                    {entry.body && <p className={styles.itemMuted}>{entry.body.slice(0, 220)}{entry.body.length > 220 ? "…" : ""}</p>}

                    {tags.length > 0 && (
                      <div className={styles.metaRow}>
                        {tags.map((tag, idx) => <span className="tag" key={`${tag}-${idx}`}>{tag}</span>)}
                      </div>
                    )}

                    <div className={styles.cardFooter}>
                      <div className={styles.actionRow}>
                        {entry.url && (
                          <a className="button small primary" href={entry.url} target="_blank" rel="noopener noreferrer">
                            打开入口 <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
                        )}
                        {sharePath && <a className="button small" href={sharePath}>查看完整指南</a>}
                      </div>
                      {entry.editable && (
                        <div className={styles.actionRow}>
                          {!entry.publishedAt && (
                            <button
                              type="button"
                              className="button small"
                              disabled={channelSaving}
                              onClick={() => {
                                if (window.confirm(`发布渠道“${entry.title}”到团队？请确认链接中不含个人密钥。`)) {
                                  void writeChannel({ action: "publish", id: entry.id }, "已发布到团队便宜渠道");
                                }
                              }}
                            >
                              发布
                            </button>
                          )}
                          <button type="button" className="button small" disabled={channelSaving} onClick={() => { setChannelError(""); setChannelEditor(entry); }}>
                            编辑
                          </button>
                          <button
                            type="button"
                            className="button small danger"
                            disabled={channelSaving}
                            onClick={() => {
                              if (window.confirm(`删除渠道“${entry.title}”？`)) {
                                void writeChannel({ action: "delete", id: entry.id }, "已删除");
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
        </>
      )}

      {showSources && newsQuery.data.isAdmin && (
        <Modal title="管理资讯 RSS / Atom 订阅源" onClose={() => setShowSources(false)}>
          <div className="form">
            <form className="form" onSubmit={handleAddSource}>
              <div className="form-row">
                <label className="field">
                  源名称
                  <input name="name" required maxLength={80} placeholder="例如 DeepSeek 官方 / 量子位" />
                </label>
                <div className="field">
                  <label htmlFor="news-source-category">分类</label>
                  <select id="news-source-category" name="category" defaultValue="model_release">
                    <option value="model_release">大模型与工具发布</option>
                    <option value="tech_news">科技与 AI 新闻</option>
                  </select>
                </div>
              </div>
              <label className="field">
                RSS / Atom 链接
                <input name="url" type="url" required maxLength={500} placeholder="https://example.com/rss.xml" />
              </label>
              {sourceError && <p className="notice" role="alert">{sourceError}</p>}
              <div className="form-actions">
                <button className="button primary" disabled={sourceSaving}>
                  <Plus size={14} aria-hidden="true" />
                  添加订阅源
                </button>
              </div>
            </form>

            <div className={styles.matchList}>
              {(newsQuery.data.sources ?? []).map((src) => (
                <div key={src.id} className={styles.sourceRow}>
                  <div className={styles.sourceInfo}>
                    <strong>
                      {src.name} · <span className="secondary-text">{src.category === "model_release" ? "模型发布" : "科技新闻"}</span>
                    </strong>
                    <span className="secondary-text">{src.url}</span>
                    <span className="secondary-text">
                      {src.lastOkAt ? `上次成功 ${formatTime(src.lastOkAt)}` : "尚未成功同步"}
                      {src.lastError ? ` · 最近报错：${src.lastError}` : ""}
                    </span>
                  </div>
                  <div className={styles.actionRow}>
                    <button type="button" className="button small" disabled={sourceSaving} onClick={() => void handleToggleSource(src)}>
                      {src.enabled ? "已启用" : "已停用"}
                    </button>
                    <button type="button" className="button small danger" disabled={sourceSaving} onClick={() => void handleDeleteSource(src)}>
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {channelEditor && (
        <LibraryEditor
          entry={channelEditor === "new" ? null : channelEditor}
          initialKind="channel"
          lockKind="channel"
          channels={allChannels.map((c) => c.title)}
          busy={channelSaving}
          error={channelError}
          onClose={() => { if (!channelSaving) setChannelEditor(null); }}
          onSave={handleSaveChannel}
        />
      )}
    </div>
  );
}
