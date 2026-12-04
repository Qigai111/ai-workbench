"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, CheckCircle2, Compass, LoaderCircle, RefreshCw, RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
import { useIsAdmin } from "@/components/AdminContext";
import { AiAdvisorModal } from "@/components/AiAdvisorModal";
import { apiRequest, useApi } from "@/components/ClientPage";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import {
  ADVISOR_BUDGETS,
  ADVISOR_ENVIRONMENTS,
  ADVISOR_PLAYBOOK_COUNT,
  PRESET_CATEGORIES,
  PRESET_PERSONAS,
  labelOfGoal,
  labelOfSub,
  type AdvisorInput,
  type AiEnhancedPlan,
  type DeterministicRecommendation,
  type PresetPersona,
  type RankedPlan,
} from "@/lib/ai-advisor";
import styles from "@/app/(workbench)/discover/discover.module.css";

interface RecommendResponse {
  baseline: DeterministicRecommendation;
  aiPlan: (AiEnhancedPlan & { cached: boolean; model: string; createdAt: string }) | null;
  aiError?: string | null;
  aiMeta: { enabled: boolean; dailyLimit: number; remainingToday: number };
}

function buildCleanAdvisorPayload(
  input: AdvisorInput,
  overrides: { enhanceWithAi: boolean; bypassCache?: boolean },
): AdvisorInput {
  return {
    goals: [...input.goals],
    subScenarios: [...input.subScenarios],
    budget: input.budget,
    environment: input.environment,
    concerns: Array.isArray(input.concerns) ? [...input.concerns] : [],
    customNote: typeof input.customNote === "string" ? input.customNote.trim().slice(0, 200) : "",
    enhanceWithAi: overrides.enhanceWithAi,
    bypassCache: Boolean(overrides.bypassCache),
  };
}

interface SavedReport {
  input: AdvisorInput;
  baseline: DeterministicRecommendation;
  aiPlan: RecommendResponse["aiPlan"];
  sourceLabel: string;
  presetId?: string;
}

const STORAGE_KEY = "aiw_advisor_report_v4";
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
      Array.isArray(parsed?.baseline?.alternatives) &&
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
  const isAdmin = useIsAdmin();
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
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [presetFilter, setPresetFilter] = useState<string>("all");
  const [submitting, setSubmitting] = useState(false);
  const [enhancingAi, setEnhancingAi] = useState(false);
  const [modalError, setModalError] = useState("");
  const [pageError, setPageError] = useState("");
  const [aiError, setAiError] = useState("");
  const aiSeqRef = useRef(0);

  async function fetchAiDeepReview(targetReport: SavedReport, bypassCache = false) {
    const seq = ++aiSeqRef.current;
    setEnhancingAi(true);
    setAiError("");
    setPageError("");
    try {
      const payload = buildCleanAdvisorPayload(targetReport.input, {
        enhanceWithAi: true,
        bypassCache,
      });
      const data = await apiRequest<RecommendResponse>("/api/ai/recommend", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (aiSeqRef.current !== seq) return;
      saveReportToStore({
        ...targetReport,
        input: payload,
        baseline: data.baseline,
        aiPlan: data.aiPlan ?? targetReport.aiPlan,
      });
      if (data.aiError) {
        setAiError(data.aiError);
      }
      await aiConfig.refresh();
    } catch (cause) {
      if (aiSeqRef.current !== seq) return;
      setAiError(cause instanceof Error ? cause.message : "AI 深度点评暂时不可用，请重试");
    } finally {
      if (aiSeqRef.current === seq) {
        setEnhancingAi(false);
      }
    }
  }

  async function runRecommendation(input: AdvisorInput, sourceLabel: string, presetId?: string) {
    setSubmitting(true);
    setModalError("");
    setPageError("");
    setAiError("");
    const wantAi = Boolean(input.enhanceWithAi && aiConfig.data.enabled);
    const baselinePayload = buildCleanAdvisorPayload(input, { enhanceWithAi: false, bypassCache: false });
    try {
      // Phase 1: instantly compute and display deterministic Top-3 playbooks & buying matrix.
      const data = await apiRequest<RecommendResponse>("/api/ai/recommend", {
        method: "POST",
        body: JSON.stringify(baselinePayload),
      });
      const nextReport: SavedReport = {
        input: { ...baselinePayload, enhanceWithAi: wantAi },
        baseline: data.baseline,
        aiPlan: null,
        sourceLabel,
        presetId,
      };
      saveReportToStore(nextReport);
      setActivePlanId(data.baseline.alternatives[0]?.id ?? data.baseline.primary.id);
      setModalOpen(false);
      setSubmitting(false);

      // Phase 2: automatically generate Site AI deep review by default when enabled.
      if (wantAi || (input.enhanceWithAi && data.aiMeta.enabled)) {
        void fetchAiDeepReview(nextReport, false);
      } else {
        aiSeqRef.current += 1;
        setEnhancingAi(false);
        await aiConfig.refresh();
      }
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "生成选型方案失败";
      if (modalOpen) setModalError(msg);
      else setPageError(msg);
      setSubmitting(false);
    }
  }

  function requestAiReviewOnCurrentReport(bypassCache = false) {
    if (!report || enhancingAi) return;
    void fetchAiDeepReview(report, bypassCache);
  }

  function openWizard(initial?: Partial<AdvisorInput> | null) {
    setModalError("");
    setModalInitial(initial ?? report?.input ?? null);
    setModalOpen(true);
  }

  function loadPreset(preset: PresetPersona) {
    void runRecommendation(
      {
        ...preset.input,
        customNote: "",
        enhanceWithAi: aiConfig.data.enabled || aiConfig.loading,
        bypassCache: false,
      },
      `典型方案 · ${preset.title}`,
      preset.id,
    );
  }

  const alternatives: RankedPlan[] = report
    ? report.baseline.alternatives.length > 0
      ? report.baseline.alternatives
      : [{ ...report.baseline.primary, roleLabel: "首选推荐", routeTag: report.baseline.primary.buyingWay }]
    : [];
  const selectedPlan: RankedPlan | null =
    alternatives.find((alt) => alt.id === activePlanId) ?? alternatives[0] ?? null;

  const filteredPresets = presetFilter === "all"
    ? PRESET_PERSONAS
    : PRESET_PERSONAS.filter((p) => p.category === presetFilter);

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

      {isAdmin && !aiConfig.loading && !aiConfig.data.enabled && (
        <div className={styles.adminHintBar}>
          <span>
            <strong>站长提示：</strong>站点 AI 引擎尚未启用，目前选型运行在本地 20 套规则方案库；在管理后台 30 秒填入智谱免费层或复用已有账户 Key，即可开启个性化 AI 深度点评与账单体检。
          </span>
          <Link className="button small primary" href="/settings/admin">
            <Sparkles size={13} aria-hidden="true" />
            去管理后台接入站点 AI
          </Link>
        </div>
      )}

      {pageError && <p className="notice" role="alert">{pageError}</p>}

      {!report || !selectedPlan ? (
        <section className={styles.advisorHero} aria-label="AI 选型引导">
          <div className={styles.advisorHeroCopy}>
            <span className="tag cyan" style={{ justifySelf: "start" }}>
              5 步多选决策树 · {ADVISOR_PLAYBOOK_COUNT} 套落地路线库 · Top 3 方案对比
            </span>
            <h2>你到底适合哪一种 AI、哪种用法、怎么买最省钱？</h2>
            <p>
              不用自己挨个踩坑对比 ChatGPT、Claude、Gemini、DeepSeek、TRAE、GLM、中转站和合租路线。
              点开选型向导回答 5 个大白话问题，立刻横向对比最匹配你的 3 套差异化组合与三路买法。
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
                onClick={() => requestAiReviewOnCurrentReport(Boolean(report.aiPlan))}
                title={aiConfig.data.enabled ? `今日剩余 ${aiConfig.data.remainingToday} 次` : "站长在管理后台启用站点 AI 后可用"}
              >
                {enhancingAi ? <LoaderCircle size={14} className="sync-spinner" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
                {enhancingAi ? "AI 点评生成中…" : report.aiPlan ? "重新生成 AI 点评" : "立即生成 AI 深度点评"}
              </button>
            </div>
          </div>

          {enhancingAi && !report.aiPlan && (
            <div className={styles.aiBox} aria-label="站点 AI 正在生成深度点评" role="status">
              <div className={styles.cardHead}>
                <span className={styles.aiBadge}>
                  <LoaderCircle size={15} className="sync-spinner" aria-hidden="true" />
                  站点 AI 正在结合你的多选条件生成专属深度点评…
                </span>
                <span className="tag">规则报告已就绪，可先浏览下方对比</span>
              </div>
              <p className={styles.itemMuted}>
                正在综合你的预算、网络环境、痛点以及站内渠道与 Skill 清单定制落地建议（通常需 3–10 秒）。
              </p>
            </div>
          )}

          {aiError && !enhancingAi && (
            <div className={styles.aiBox} role="alert" style={{ borderColor: "var(--amber)" }}>
              <div className={styles.cardHead}>
                <span className={styles.aiBadge} style={{ color: "var(--amber)" }}>
                  <Sparkles size={15} aria-hidden="true" />
                  站点 AI 深度点评本次未完成（已保留完整规则报告）
                </span>
                <button
                  type="button"
                  className="button small primary"
                  disabled={enhancingAi || !aiConfig.data.enabled}
                  onClick={() => requestAiReviewOnCurrentReport(false)}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  重试 AI 点评
                </button>
              </div>
              <p className={styles.itemSummary}>{aiError}</p>
            </div>
          )}

          {report.aiPlan && (
            <div className={styles.aiBox} aria-label="站点 AI 定制点评">
              <div className={styles.cardHead}>
                <span className={styles.aiBadge}>
                  <Sparkles size={15} aria-hidden="true" />
                  站点 AI 深度点评 · {report.aiPlan.model}
                </span>
                <span className="tag">{enhancingAi ? "正在重新生成…" : report.aiPlan.cached ? "24h 缓存命中" : "实时生成"}</span>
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
              {report.aiPlan.pitfalls.length > 0 && (
                <div>
                  <p className={styles.itemMuted} style={{ marginBottom: 4 }}><strong>AI 重点提醒</strong></p>
                  <ul className={styles.warnList}>
                    {report.aiPlan.pitfalls.map((tip, i) => <li key={i}>{tip}</li>)}
                  </ul>
                </div>
              )}
              {(report.aiPlan.recommendedChannels.length > 0 || report.aiPlan.recommendedSkills.length > 0) && (
                <div className={styles.metaRow}>
                  {report.aiPlan.recommendedChannels.map((ch) => (
                    <Link className="tag cyan" key={`ch-${ch}`} href="/discover/news?tab=channels">
                      推荐渠道 · {ch}
                    </Link>
                  ))}
                  {report.aiPlan.recommendedSkills.map((sk) => (
                    <Link className="tag" key={`sk-${sk}`} href="/discover/skills">
                      推荐 Skill · {sk}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Core Verdict Card with Top-3 Switcher */}
          <article className={styles.card}>
            {alternatives.length > 1 && (
              <div style={{ display: "grid", gap: 8 }}>
                <div className="section-heading" style={{ marginBottom: 0 }}>
                  <h3>为你筛出 {alternatives.length} 套差异化路线（点击切换对比）</h3>
                  <span className="secondary-text">从 {ADVISOR_PLAYBOOK_COUNT} 套落地组合中按预算、网络与用途排序</span>
                </div>
                <div className={styles.planTabsGrid} role="group" aria-label="推荐方案切换">
                  {alternatives.map((plan) => {
                    const isActive = plan.id === selectedPlan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        className={styles.planTabBtn}
                        aria-pressed={isActive}
                        onClick={() => setActivePlanId(plan.id)}
                      >
                        <div className={styles.metaRow}>
                          <span className={`tag ${isActive ? "cyan" : ""}`}>{plan.roleLabel}</span>
                          <span className="tag">{plan.routeTag}</span>
                        </div>
                        <span className={styles.planTabTitle}>{plan.title}</span>
                        <span className={styles.planTabCost}>{plan.estimatedCost}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={styles.resultHero}>
              <div className={styles.cardHead}>
                <div>
                  <div className={styles.metaRow} style={{ marginBottom: 8 }}>
                    <span className="tag cyan">{selectedPlan.roleLabel}</span>
                    <span className="tag">{selectedPlan.buyingWay}</span>
                  </div>
                  <h2 className={styles.resultTitle}>{selectedPlan.title}</h2>
                </div>
                <span className="tag" style={{ fontSize: 14.5, fontWeight: 600 }}>{selectedPlan.estimatedCost}</span>
              </div>
              <p className={styles.itemSummary}><strong>最适合的使用方式：</strong>{selectedPlan.usageMode}</p>
              <div className={styles.resultMeta}>
                {selectedPlan.models.map((m) => <span className="tag" key={m}>{m}</span>)}
              </div>
              <p className={styles.itemSummary}>{selectedPlan.summary}</p>
              {selectedPlan.id === report.baseline.primary.id && (
                <div>
                  <p className={styles.itemMuted} style={{ marginBottom: 6 }}><strong>为什么这套最适合你</strong></p>
                  <ul className={styles.fitList}>
                    {report.baseline.fitReasons.map((reason, idx) => <li key={idx}>{reason}</li>)}
                  </ul>
                </div>
              )}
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

            {/* Steps + Pitfalls & Matched Library */}
            <div className={styles.reportTwoCol}>
              <div className={styles.card} style={{ boxShadow: "none", background: "var(--panel-soft)" }}>
                <h3>今天就能照抄的 3 步（{selectedPlan.roleLabel}）</h3>
                <ol className={styles.stepList}>
                  {selectedPlan.steps.map((step, i) => <li key={i}>{step}</li>)}
                </ol>
                {selectedPlan.id === report.baseline.primary.id && report.baseline.backup.id !== selectedPlan.id && (
                  <div className={styles.matchItem} style={{ background: "var(--panel)" }}>
                    <div className={styles.matchInfo}>
                      <strong>{report.baseline.backupLabel}：{report.baseline.backup.title}</strong>
                      <span>{report.baseline.backup.buyingWay} · {report.baseline.backup.estimatedCost}</span>
                    </div>
                    <button
                      type="button"
                      className="button small"
                      onClick={() => setActivePlanId(report.baseline.backup.id)}
                    >
                      切过去看
                    </button>
                  </div>
                )}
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

      {/* Always-available Quick-Copy Presets with Category Filter */}
      <section className={styles.pageStack} style={{ gap: 12 }} aria-label="常见典型人群抄作业方案">
        <div className="section-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2>懒得答题？直接抄常见人群的成熟方案（{PRESET_PERSONAS.length} 套）</h2>
            <p className="secondary-text" style={{ marginTop: 3 }}>按场景筛选，点任意一张卡立刻看 Top 3 方案对比与三路买法横评，也可带着预设进向导微调。</p>
          </div>
        </div>
        <div className={styles.chipRow} role="group" aria-label="按场景筛选典型方案">
          {PRESET_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={styles.chipBtn}
              aria-pressed={presetFilter === cat.id}
              onClick={() => setPresetFilter(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className={styles.presetGrid}>
          {filteredPresets.map((preset) => {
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
