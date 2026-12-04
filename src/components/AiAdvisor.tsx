"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, CheckCircle2, Compass, RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
import { AiAdvisorModal } from "@/components/AiAdvisorModal";
import { apiRequest, useApi } from "@/components/ClientPage";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import {
  ADVISOR_BUDGETS,
  ADVISOR_ENVIRONMENTS,
  PRESET_PERSONAS,
  labelOfGoal,
  labelOfSub,
  type AdvisorInput,
  type AiEnhancedPlan,
  type DeterministicRecommendation,
  type PresetPersona,
} from "@/lib/ai-advisor";
import styles from "@/app/(workbench)/discover/discover.module.css";

interface RecommendResponse {
  baseline: DeterministicRecommendation;
  aiPlan: (AiEnhancedPlan & { cached: boolean; model: string; createdAt: string }) | null;
  aiMeta: { enabled: boolean; dailyLimit: number; remainingToday: number };
}

interface SavedReport {
  input: AdvisorInput;
  baseline: DeterministicRecommendation;
  aiPlan: RecommendResponse["aiPlan"];
  sourceLabel: string;
  presetId?: string;
}

const STORAGE_KEY = "aiw_advisor_report_v3";
const reportListeners = new Set<() => void>();
let cachedReportRaw: string | null = null;
let cachedReportParsed: SavedReport | null = null;

function subscribeSavedReport(listener: () => void) {
  reportListeners.add(listener);
  return () => { reportListeners.delete(listener); };
}

function getSavedReportSnapshot(): SavedReport | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedReportRaw) return cachedReportParsed;
    cachedReportRaw = raw;
    if (!raw) {
      cachedReportParsed = null;
      return null;
    }
    const parsed = JSON.parse(raw) as SavedReport;
    cachedReportParsed =
      parsed?.baseline?.primary?.id &&
      Array.isArray(parsed?.baseline?.buyingMatrix) &&
      Array.isArray(parsed?.input?.goals)
        ? parsed
        : null;
    return cachedReportParsed;
  } catch {
    return null;
  }
}

function saveReportToStore(next: SavedReport) {
  const raw = JSON.stringify(next);
  cachedReportRaw = raw;
  cachedReportParsed = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {}
  for (const listener of reportListeners) listener();
}

function summarizeSelection(input: AdvisorInput): string[] {
  const goalsText = input.goals.map(labelOfGoal).join(" + ");
  const subsText = input.subScenarios.length <= 2
    ? input.subScenarios.map(labelOfSub).join(" · ")
    : `${labelOfSub(input.subScenarios[0])} 等 ${input.subScenarios.length} 项`;
  const budget = ADVISOR_BUDGETS.find((b) => b.id === input.budget)?.label ?? input.budget;
  const env = ADVISOR_ENVIRONMENTS.find((e) => e.id === input.environment)?.label ?? input.environment;
  return [goalsText, subsText, budget, env];
}

export function AiAdvisor() {
  const params = useSearchParams();
  const autoOpen = params.get("wizard") === "1";

  const aiConfig = useApi<{ enabled: boolean; dailyUserLimit: number; remainingToday: number }>("/api/site-ai/config", {
    enabled: false,
    dailyUserLimit: 20,
    remainingToday: 0,
  });

  const report = useSyncExternalStore(subscribeSavedReport, getSavedReportSnapshot, () => null);
  const [modalOpen, setModalOpen] = useState(autoOpen);
  const [modalInitial, setModalInitial] = useState<Partial<AdvisorInput> | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [enhancingAi, setEnhancingAi] = useState(false);
  const [modalError, setModalError] = useState("");
  const [pageError, setPageError] = useState("");

  async function runRecommendation(input: AdvisorInput, sourceLabel: string, presetId?: string) {
    setSubmitting(true);
    setModalError("");
    setPageError("");
    try {
      const data = await apiRequest<RecommendResponse>("/api/ai/recommend", {
        method: "POST",
        body: JSON.stringify(input),
      });
      saveReportToStore({
        input,
        baseline: data.baseline,
        aiPlan: data.aiPlan,
        sourceLabel,
        presetId,
      });
      setModalOpen(false);
      await aiConfig.refresh();
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "生成选型方案失败";
      if (modalOpen) setModalError(msg);
      else setPageError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function requestAiReviewOnCurrentReport() {
    if (!report || enhancingAi) return;
    setEnhancingAi(true);
    setPageError("");
    try {
      const data = await apiRequest<RecommendResponse>("/api/ai/recommend", {
        method: "POST",
        body: JSON.stringify({ ...report.input, enhanceWithAi: true }),
      });
      saveReportToStore({ ...report, baseline: data.baseline, aiPlan: data.aiPlan });
      await aiConfig.refresh();
    } catch (cause) {
      setPageError(cause instanceof Error ? cause.message : "AI 深度点评失败");
    } finally {
      setEnhancingAi(false);
    }
  }

  function openWizard(initial?: Partial<AdvisorInput> | null) {
    setModalError("");
    setModalInitial(initial ?? report?.input ?? null);
    setModalOpen(true);
  }

  function loadPreset(preset: PresetPersona) {
    void runRecommendation(
      { ...preset.input, customNote: "", enhanceWithAi: false },
      `典型方案 · ${preset.title}`,
      preset.id,
    );
  }

  return (
    <div className={styles.pageStack}>
      <WorkspaceHeader area="discover">
        <button type="button" className="button primary" onClick={() => openWizard(report?.input ?? null)}>
          <Compass size={15} aria-hidden="true" />
          {report ? "重新选型" : "开始 AI 选型"}
        </button>
        <Link className="button" href="/discover/news?tab=channels">
          便宜渠道 <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
        <Link className="button" href="/discover/skills">
          Skill 仓库 <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </WorkspaceHeader>

      {pageError && <p className="notice" role="alert">{pageError}</p>}

      {!report ? (
        <section className={styles.advisorHero} aria-label="AI 选型引导">
          <div className={styles.advisorHeroCopy}>
            <span className="tag cyan" style={{ justifySelf: "start" }}>5 步决策树 · 30 秒出方案</span>
            <h2>你到底适合哪一种 AI、哪种用法、怎么买最省钱？</h2>
            <p>
              不用自己挨个踩坑对比 ChatGPT、Claude、Gemini、DeepSeek、中转站和国产包月。
              点开选型向导回答 5 个大白话问题，立刻给你一份带「三路买法横评」与站内渠道/Skill 联动的落地方案。
            </p>
          </div>
          <div className={styles.advisorHeroActions}>
            <button type="button" className="button primary" style={{ minHeight: 46, paddingInline: 22 }} onClick={() => openWizard(null)}>
              <Sparkles size={16} aria-hidden="true" />
              开始 30 秒 AI 选型向导
            </button>
          </div>
        </section>
      ) : (
        <section className={styles.reportStack} aria-label="我的专属 AI 选型报告">
          <div className={styles.reportBanner}>
            <div className={styles.metaRow}>
              <span className="tag cyan">{report.sourceLabel}</span>
              {summarizeSelection(report.input).map((chip) => (
                <span className="tag" key={chip}>{chip}</span>
              ))}
            </div>
            <div className={styles.actionRow}>
              <button
                type="button"
                className="button small"
                onClick={() => openWizard(report.input)}
              >
                <RotateCcw size={14} aria-hidden="true" />
                重新选型 / 微调条件
              </button>
              <button
                type="button"
                className="button small primary"
                disabled={enhancingAi || !aiConfig.data.enabled}
                onClick={() => void requestAiReviewOnCurrentReport()}
                title={aiConfig.data.enabled ? `今日剩余 ${aiConfig.data.remainingToday} 次` : "站长启用站点 AI 后可用"}
              >
                <Sparkles size={14} aria-hidden="true" />
                {enhancingAi ? "AI 点评生成中…" : report.aiPlan ? "刷新 AI 深度点评" : "让站点 AI 深度点评"}
              </button>
            </div>
          </div>

          {report.aiPlan && (
            <div className={styles.aiBox} aria-label="站点 AI 定制点评">
              <div className={styles.cardHead}>
                <span className={styles.aiBadge}>
                  <Sparkles size={15} aria-hidden="true" />
                  站点 AI 深度点评 · {report.aiPlan.model}
                </span>
                <span className="tag">{report.aiPlan.cached ? "24h 缓存命中" : "实时生成"}</span>
              </div>
              <h3 className={styles.resultTitle}>{report.aiPlan.headline}</h3>
              <div className={styles.resultMeta}>
                <span className="tag cyan">{report.aiPlan.primaryTitle}</span>
                <span className="tag">{report.aiPlan.estimatedCost}</span>
                {report.aiPlan.primaryModels.map((m) => <span className="tag" key={m}>{m}</span>)}
              </div>
              <p className={styles.itemSummary}><strong>落地方式：</strong>{report.aiPlan.primaryMode}</p>
              <p className={styles.itemSummary}>{report.aiPlan.whyFit}</p>
              <ol className={styles.stepList}>
                {report.aiPlan.actionSteps.map((s, i) => <li key={i}>{s}</li>)}
              </ol>
              <p className={styles.itemMuted}><strong>省钱/备选退路：</strong>{report.aiPlan.backupTip}</p>
            </div>
          )}

          {/* Core Verdict Card */}
          <article className={styles.card}>
            <div className={styles.resultHero}>
              <div className={styles.cardHead}>
                <div>
                  <div className={styles.metaRow} style={{ marginBottom: 8 }}>
                    <span className="tag cyan">首选组合</span>
                    <span className="tag">{report.baseline.primary.buyingWay}</span>
                  </div>
                  <h2 className={styles.resultTitle}>{report.baseline.primary.title}</h2>
                </div>
                <span className="tag" style={{ fontSize: 14.5, fontWeight: 600 }}>{report.baseline.primary.estimatedCost}</span>
              </div>
              <p className={styles.itemSummary}><strong>最适合的使用方式：</strong>{report.baseline.primary.usageMode}</p>
              <div className={styles.resultMeta}>
                {report.baseline.primary.models.map((m) => <span className="tag" key={m}>{m}</span>)}
              </div>
              <p className={styles.itemSummary}>{report.baseline.primary.summary}</p>
              <div>
                <p className={styles.itemMuted} style={{ marginBottom: 6 }}><strong>为什么这套最适合你</strong></p>
                <ul className={styles.fitList}>
                  {report.baseline.fitReasons.map((reason, idx) => <li key={idx}>{reason}</li>)}
                </ul>
              </div>
            </div>

            {/* Three-way Buying Comparison Matrix */}
            <div>
              <div className="section-heading">
                <h3>三种买法横评（结合你的预算与网络条件）</h3>
                <span className="secondary-text">帮你避开花冤枉钱和封号坑</span>
              </div>
              <div className={styles.buyingGrid}>
                {report.baseline.buyingMatrix.map((opt) => (
                  <div
                    key={opt.id}
                    className={`${styles.buyingCard} ${
                      opt.verdict === "recommended"
                        ? styles.buyingCardRecommended
                        : opt.verdict === "avoid"
                          ? styles.buyingCardAvoid
                          : ""
                    }`}
                  >
                    <div className={styles.cardHead}>
                      <strong>{opt.label}</strong>
                      <span className={`tag ${opt.verdict === "recommended" ? "cyan" : opt.verdict === "avoid" ? "danger" : ""}`}>
                        {opt.verdictLabel}
                      </span>
                    </div>
                    <div className={styles.buyingPrice}>{opt.estimatedCost}</div>
                    <p className={styles.itemSummary}><strong>优势：</strong>{opt.pros}</p>
                    <p className={styles.itemMuted}><strong>注意：</strong>{opt.risk}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Steps + Pitfalls & Backup */}
            <div className={styles.reportTwoCol}>
              <div className={styles.card} style={{ boxShadow: "none", background: "var(--panel-soft)" }}>
                <h3>今天就能照抄的 3 步</h3>
                <ol className={styles.stepList}>
                  {report.baseline.primary.steps.map((step, i) => <li key={i}>{step}</li>)}
                </ol>
                <div className={styles.matchItem} style={{ background: "var(--panel)" }}>
                  <div className={styles.matchInfo}>
                    <strong>{report.baseline.backupLabel}：{report.baseline.backup.title}</strong>
                    <span>{report.baseline.backup.buyingWay} · {report.baseline.backup.estimatedCost}</span>
                  </div>
                </div>
              </div>

              <div className={styles.card} style={{ boxShadow: "none", background: "var(--panel-soft)" }}>
                <h3>针对你的避坑提醒</h3>
                <ul className={styles.warnList}>
                  {report.baseline.pitfalls.map((tip, i) => <li key={i}>{tip}</li>)}
                </ul>

                {report.baseline.matchedChannels.length > 0 && (
                  <div>
                    <div className="section-heading">
                      <h3>站内匹配的便宜渠道</h3>
                      <Link className="text-link" href="/discover/news?tab=channels">全部 <ArrowUpRight size={14} /></Link>
                    </div>
                    <div className={styles.matchList}>
                      {report.baseline.matchedChannels.map((item) => (
                        <div key={item.id} className={styles.matchItem} style={{ background: "var(--panel)" }}>
                          <div className={styles.matchInfo}>
                            <strong>{item.title}</strong>
                            <span>{item.pricing ? `${item.pricing} · ` : ""}{item.subtitle}</span>
                          </div>
                          <Link className="button small" href={item.shareHref}>查看</Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {report.baseline.matchedSkills.length > 0 && (
                  <div>
                    <div className="section-heading">
                      <h3>推荐顺手装的 Skill</h3>
                      <Link className="text-link" href="/discover/skills">Skill 仓库 <ArrowUpRight size={14} /></Link>
                    </div>
                    <div className={styles.matchList}>
                      {report.baseline.matchedSkills.map((item) => (
                        <div key={item.id} className={styles.matchItem} style={{ background: "var(--panel)" }}>
                          <div className={styles.matchInfo}>
                            <strong>
                              <CheckCircle2 size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 5, color: "var(--cyan)" }} aria-hidden="true" />
                              {item.title}
                            </strong>
                            <span>{item.tool ? `${item.tool} · ` : ""}{item.subtitle}</span>
                          </div>
                          <a className="button small" href={`/api/library/${item.id}/download`}>下载 ZIP</a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </article>
        </section>
      )}

      {/* Always-available Quick-Copy Presets */}
      <section className={styles.pageStack} style={{ gap: 12 }} aria-label="常见典型人群抄作业方案">
        <div className="section-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2>懒得答题？直接抄常见人群的成熟方案</h2>
            <p className="secondary-text" style={{ marginTop: 3 }}>点任意一张卡立刻看完整配置与三路买法横评，也可以带着预设进向导微调。</p>
          </div>
        </div>
        <div className={styles.presetGrid}>
          {PRESET_PERSONAS.map((preset) => {
            const active = report?.presetId === preset.id;
            return (
              <article key={preset.id} className={`${styles.presetCard} ${active ? styles.presetCardActive : ""}`}>
                <div className={styles.cardHead}>
                  <h3 className={styles.itemTitle}>{preset.title}</h3>
                  <span className="tag cyan">{preset.tag}</span>
                </div>
                <p className={styles.itemMuted}>{preset.tagline}</p>
                <p className={styles.itemSummary}><strong>组合：</strong>{preset.quickStack}</p>
                <div className={styles.cardFooter}>
                  <span className={styles.buyingPrice}>{preset.estimatedCost}</span>
                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className="button small"
                      disabled={submitting}
                      onClick={() => openWizard({ ...preset.input, customNote: "" })}
                    >
                      <SlidersHorizontal size={13} aria-hidden="true" />
                      微调
                    </button>
                    <button
                      type="button"
                      className={`button small ${active ? "" : "primary"}`}
                      disabled={submitting}
                      onClick={() => loadPreset(preset)}
                    >
                      {active ? "当前展示" : "查看方案"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {modalOpen && (
        <AiAdvisorModal
          initial={modalInitial}
          aiEnabled={aiConfig.data.enabled}
          aiRemainingToday={aiConfig.data.remainingToday}
          busy={submitting}
          error={modalError}
          onClose={() => setModalOpen(false)}
          onComplete={(input) => void runRecommendation(input, "我的专属定制结果")}
        />
      )}
    </div>
  );
}
