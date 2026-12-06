"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  CheckCircle2,
  ClipboardList,
  Compass,
  Edit3,
  ExternalLink,
  Send,
  Users,
  Wallet,
} from "lucide-react";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";
import {
  formatSurveyModelsLabel,
  SURVEY_MAINTAIN_META,
  SURVEY_MAINTAIN_OPTIONS,
  SURVEY_MODEL_KEYS,
  SURVEY_MODEL_META,
  SURVEY_MONTHLY_SPEND_META,
  SURVEY_MONTHLY_SPENDS,
  SURVEY_OPEN,
  type SurveyMaintainOption,
  type SurveyModelKey,
  type SurveyMonthlySpend,
} from "@/lib/survey";
import styles from "@/app/survey/survey.module.css";

interface SubmittedPayload {
  updated: boolean;
  name: string;
  studentId: string;
  monthlySpend: SurveyMonthlySpend;
  models: SurveyModelKey[];
  otherModel: string;
  willingToMaintain: SurveyMaintainOption;
  note: string;
}

const CORE_FEATURES = [
  {
    icon: Activity,
    title: "额度与用量总览",
    desc: "聚合 Codex、Gemini、GLM 与中转站额度，自动统计 Tokens 与模型排行",
  },
  {
    icon: Wallet,
    title: "订阅与账单记账",
    desc: "统一管理 AI 会员续费、充值记录与月度花销，开销一目了然",
  },
  {
    icon: Compass,
    title: "AI 选型与早报比价",
    desc: "AI 智能选型顾问、模型能力榜、订阅比价与每日精选 AI 早报",
  },
  {
    icon: Users,
    title: "团队空间与共建",
    desc: "团队用量榜、共享额度池、资料分享与 GitHub 开源协作维护",
  },
] as const;

export function SurveyForm() {
  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [monthlySpend, setMonthlySpend] = useState<SurveyMonthlySpend | "">("");
  const [models, setModels] = useState<SurveyModelKey[]>([]);
  const [otherModel, setOtherModel] = useState("");
  const [willingToMaintain, setWillingToMaintain] = useState<SurveyMaintainOption | "">("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<SubmittedPayload | null>(null);

  const completedCount = [
    name.trim().length > 0,
    studentId.trim().length >= 4,
    monthlySpend !== "",
    models.length > 0 || otherModel.trim().length > 0,
    willingToMaintain !== "",
  ].filter(Boolean).length;

  const progressPct = Math.round((completedCount / 5) * 100);
  const showOtherInput = models.includes("other") || otherModel.trim().length > 0;

  function toggleModel(key: SurveyModelKey) {
    setError("");
    setModels((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");

    const trimmedName = name.trim();
    const trimmedStudentId = studentId.trim();
    const trimmedOther = otherModel.trim();

    if (!trimmedName) {
      setError("请填写你的姓名。");
      return;
    }
    if (!/^[A-Za-z0-9_-]{4,32}$/.test(trimmedStudentId)) {
      setError("学号需为 4–32 位数字或字母（不含空格）。");
      return;
    }
    if (!monthlySpend) {
      setError("请选择你平均每月的 AI 花销区间。");
      return;
    }
    const finalModels = trimmedOther && !models.includes("other")
      ? [...models, "other" as const]
      : models;
    if (finalModels.length === 0) {
      setError("请至少选择一项你日常使用的 AI 模型或工具。");
      return;
    }
    if (finalModels.length === 1 && finalModels[0] === "other" && !trimmedOther) {
      setError("选择了「其他」，请补充具体使用的模型或工具名称。");
      return;
    }
    if (!willingToMaintain) {
      setError("请选择是否愿意参与维护网站。");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          studentId: trimmedStudentId,
          monthlySpend,
          models: finalModels,
          otherModel: trimmedOther,
          willingToMaintain,
          note: note.trim(),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        updated?: boolean;
        error?: string;
        submission?: Omit<SubmittedPayload, "updated">;
      };
      if (!response.ok || !data.ok || !data.submission) {
        setError(data.error || "提交失败，请稍后重试。");
        return;
      }
      setSubmitted({
        updated: Boolean(data.updated),
        ...data.submission,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("网络异常，请检查网络连接后重试。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div className={styles.heroTop}>
            <WorkbenchBrand />
            <span className={styles.heroBadge}>
              <ClipboardList size={13} aria-hidden="true" />
              {SURVEY_OPEN ? "成员 AI 使用调研" : "调研已结束"}
            </span>
          </div>
          <div>
            <h1>AI 使用情况与共建调查问卷</h1>
            <p className={styles.heroDesc}>
              {SURVEY_OPEN
                ? "约 1 分钟完成，用于统计大家日常 AI 开销与常用模型，并招募愿意一起维护「爱之家」网站的同学。"
                : "本次团队 AI 使用情况与共建调研已收集完毕，感谢各位同学的参与与反馈。"}
            </p>
          </div>
          {SURVEY_OPEN && !submitted && (
            <div className={styles.progressWrap} aria-label={`填写进度 ${completedCount} / 5`}>
              <div className={styles.progressMeta}>
                <span>必填进度</span>
                <strong>{completedCount} / 5</strong>
              </div>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          )}
        </header>

        {!SURVEY_OPEN ? (
          <>
            <section className={styles.successCard} aria-live="polite">
              <div className={styles.successTop}>
                <div className={styles.successIcon} aria-hidden="true">
                  <CheckCircle2 size={28} />
                </div>
                <h2>本次问卷调研已关闭</h2>
                <p>
                  已停止接收新提交，所有已提交数据均已妥善保存。如需补充或加入网站共建，欢迎直接联系站长。
                </p>
              </div>
              <div className={styles.successActions}>
                <Link className={styles.submitBtn} href="/">
                  <ExternalLink size={16} aria-hidden="true" />
                  进入爱之家工作台
                </Link>
              </div>
            </section>

            <section className={styles.featurePanel} aria-labelledby="survey-features-heading">
              <div className={styles.featureHead}>
                <h2 id="survey-features-heading">「爱之家」核心功能一览</h2>
                <span className={styles.featureTag}>团队自建 · 免费使用</span>
              </div>
              <div className={styles.featureGrid}>
                {CORE_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div key={feat.title} className={styles.featureItem}>
                      <div className={styles.featureTitleRow}>
                        <span className={styles.featureIcon} aria-hidden="true">
                          <Icon size={15} />
                        </span>
                        <strong>{feat.title}</strong>
                      </div>
                      <p>{feat.desc}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            {!submitted && (
          <section className={styles.featurePanel} aria-labelledby="survey-features-heading">
            <div className={styles.featureHead}>
              <h2 id="survey-features-heading">「爱之家」是什么？核心功能一览</h2>
              <span className={styles.featureTag}>团队自建 · 免费使用</span>
            </div>
            <div className={styles.featureGrid}>
              {CORE_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className={styles.featureItem}>
                    <div className={styles.featureTitleRow}>
                      <span className={styles.featureIcon} aria-hidden="true">
                        <Icon size={15} />
                      </span>
                      <strong>{feat.title}</strong>
                    </div>
                    <p>{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {submitted ? (
          <section className={styles.successCard} aria-live="polite">
            <div className={styles.successTop}>
              <div className={styles.successIcon} aria-hidden="true">
                <CheckCircle2 size={28} />
              </div>
              <h2>{submitted.updated ? "问卷记录已更新" : "提交成功，感谢填写！"}</h2>
              <p>
                {submitted.updated
                  ? "已按你的学号覆盖更新最新填写结果。"
                  : "你的反馈已记录，后续需要修改可用同一学号重新提交。"}
              </p>
            </div>

            <dl className={styles.receipt}>
              <div className={styles.receiptRow}>
                <dt>姓名</dt>
                <dd>{submitted.name}</dd>
              </div>
              <div className={styles.receiptRow}>
                <dt>学号</dt>
                <dd>{submitted.studentId}</dd>
              </div>
              <div className={styles.receiptRow}>
                <dt>每月 AI 花销</dt>
                <dd>{SURVEY_MONTHLY_SPEND_META[submitted.monthlySpend].label}</dd>
              </div>
              <div className={styles.receiptRow}>
                <dt>常用模型</dt>
                <dd>{formatSurveyModelsLabel(submitted.models, submitted.otherModel)}</dd>
              </div>
              <div className={styles.receiptRow}>
                <dt>网站维护意向</dt>
                <dd>{SURVEY_MAINTAIN_META[submitted.willingToMaintain].label}</dd>
              </div>
              {submitted.note && (
                <div className={styles.receiptRow}>
                  <dt>补充说明</dt>
                  <dd>{submitted.note}</dd>
                </div>
              )}
            </dl>

            <div className={styles.successActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => {
                  setSubmitted(null);
                  setError("");
                }}
              >
                <Edit3 size={16} aria-hidden="true" />
                修改刚才的填写
              </button>
              <Link className={styles.submitBtn} href="/">
                <ExternalLink size={16} aria-hidden="true" />
                进入爱之家工作台
              </Link>
            </div>
          </section>
        ) : (
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            {/* Section 1: Identity */}
            <section className={styles.section} aria-labelledby="survey-s1">
              <div className={styles.sectionHead}>
                <span className={styles.sectionStep}>1</span>
                <div>
                  <h2 id="survey-s1">基本信息</h2>
                  <p className={styles.sectionSub}>仅站长可见，同一学号重复提交会自动更新</p>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="survey-name">
                  <span>
                    姓名<span className={styles.requiredMark}>*</span>
                  </span>
                </label>
                <input
                  id="survey-name"
                  name="name"
                  type="text"
                  className={styles.input}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError("");
                  }}
                  maxLength={32}
                  autoComplete="name"
                  placeholder="请输入真实姓名"
                  required
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="survey-student-id">
                  <span>
                    学号<span className={styles.requiredMark}>*</span>
                  </span>
                  <span className={styles.labelHint}>数字或字母，无空格</span>
                </label>
                <input
                  id="survey-student-id"
                  name="studentId"
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  className={styles.input}
                  value={studentId}
                  onChange={(e) => {
                    setStudentId(e.target.value);
                    if (error) setError("");
                  }}
                  maxLength={32}
                  placeholder="例如 20230001"
                  required
                />
              </div>
            </section>

            {/* Section 2: AI Usage */}
            <section className={styles.section} aria-labelledby="survey-s2">
              <div className={styles.sectionHead}>
                <span className={styles.sectionStep}>2</span>
                <div>
                  <h2 id="survey-s2">个人 AI 使用情况</h2>
                  <p className={styles.sectionSub}>帮助了解团队整体开销与模型偏好</p>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <div className={styles.label}>
                  <span>
                    平均每月的 AI 花销<span className={styles.requiredMark}>*</span>
                  </span>
                  <span className={styles.labelHint}>单选（人民币）</span>
                </div>
                <div className={styles.spendGrid} role="radiogroup" aria-label="平均每月的 AI 花销">
                  {SURVEY_MONTHLY_SPENDS.map((key) => {
                    const meta = SURVEY_MONTHLY_SPEND_META[key];
                    const selected = monthlySpend === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`${styles.choiceCard} ${selected ? styles.choiceCardSelected : ""}`}
                        onClick={() => {
                          setMonthlySpend(key);
                          if (error) setError("");
                        }}
                      >
                        <span className={styles.choiceTitle}>{meta.label}</span>
                        <span className={styles.choiceHint}>{meta.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <div className={styles.label}>
                  <span>
                    平时主要使用哪些 AI 模型 / 工具<span className={styles.requiredMark}>*</span>
                  </span>
                  <span className={styles.labelHint}>可多选</span>
                </div>
                <div className={styles.chipGrid} role="group" aria-label="平时主要使用的 AI 模型">
                  {SURVEY_MODEL_KEYS.map((key) => {
                    const selected = models.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={selected}
                        className={`${styles.modelChip} ${selected ? styles.modelChipSelected : ""}`}
                        onClick={() => toggleModel(key)}
                      >
                        {selected && <Check size={14} aria-hidden="true" />}
                        {SURVEY_MODEL_META[key].label}
                      </button>
                    );
                  })}
                </div>
                {showOtherInput && (
                  <input
                    id="survey-other-model"
                    name="otherModel"
                    type="text"
                    className={styles.input}
                    value={otherModel}
                    onChange={(e) => {
                      setOtherModel(e.target.value);
                      if (error) setError("");
                    }}
                    maxLength={120}
                    placeholder="请填写其他常用模型或工具（如 Grok、Perplexity、Midjourney）"
                  />
                )}
              </div>
            </section>

            {/* Section 3: Maintenance willingness */}
            <section className={styles.section} aria-labelledby="survey-s3">
              <div className={styles.sectionHead}>
                <span className={styles.sectionStep}>3</span>
                <div>
                  <h2 id="survey-s3">网站共建与维护意向</h2>
                  <p className={styles.sectionSub}>「爱之家」由团队开源共建，完全自愿</p>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <div className={styles.label}>
                  <span>
                    是否愿意一起维护这个网站？<span className={styles.requiredMark}>*</span>
                  </span>
                  <span className={styles.labelHint}>单选</span>
                </div>
                <div className={styles.maintainList} role="radiogroup" aria-label="是否愿意维护网站">
                  {SURVEY_MAINTAIN_OPTIONS.map((key) => {
                    const meta = SURVEY_MAINTAIN_META[key];
                    const selected = willingToMaintain === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`${styles.maintainCard} ${selected ? styles.maintainCardSelected : ""}`}
                        onClick={() => {
                          setWillingToMaintain(key);
                          if (error) setError("");
                        }}
                      >
                        <span className={styles.radioDot} aria-hidden="true">
                          {selected && <Check size={12} strokeWidth={3} />}
                        </span>
                        <span className={styles.maintainCopy}>
                          <span className={styles.maintainTitle}>{meta.label}</span>
                          <span className={styles.maintainDesc}>{meta.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="survey-note">
                  <span>补充说明</span>
                  <span className={styles.labelHint}>选填</span>
                </label>
                <textarea
                  id="survey-note"
                  name="note"
                  className={styles.textarea}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  placeholder="例如：擅长前端 / 后端 / 运维，可留 GitHub 账号；或对爱之家工作台的功能建议"
                />
              </div>
            </section>

            {error && (
              <div className={styles.errorBox} role="alert">
                {error}
              </div>
            )}

            <div className={styles.submitBar}>
              <button type="submit" className={styles.submitBtn} disabled={submitting}>
                <Send size={16} aria-hidden="true" />
                {submitting ? "正在提交…" : "提交问卷"}
              </button>
              <p className={styles.footnote}>
                问卷无需登录即可填写 · 数据仅用于团队内部统计与维护协作
              </p>
            </div>
          </form>
        )}
          </>
        )}
      </div>
    </main>
  );
}
