"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { Modal } from "@/components/Modal";
import {
  ADVISOR_BUDGETS,
  ADVISOR_CONCERNS,
  ADVISOR_ENVIRONMENTS,
  PRIMARY_GOALS,
  SUB_SCENARIO_OWNER,
  SUB_SCENARIO_PROMPT,
  labelOfGoal,
  type AdvisorBudget,
  type AdvisorConcern,
  type AdvisorEnvironment,
  type AdvisorInput,
  type PrimaryGoal,
  type SubScenario,
} from "@/lib/ai-advisor";
import styles from "@/app/(workbench)/discover/discover.module.css";

interface AiAdvisorModalProps {
  initial?: Partial<AdvisorInput> | null;
  aiEnabled: boolean;
  aiRemainingToday: number;
  busy: boolean;
  error: string;
  onClose: () => void;
  onComplete: (input: AdvisorInput) => void;
}

export function AiAdvisorModal({
  initial,
  aiEnabled,
  aiRemainingToday,
  busy,
  error,
  onClose,
  onComplete,
}: AiAdvisorModalProps) {
  const initGoals: PrimaryGoal[] = initial?.goals?.length ? initial.goals : ["coding"];
  const initSubs: SubScenario[] = initial?.subScenarios?.length
    ? initial.subScenarios.filter((sub) => initGoals.includes(SUB_SCENARIO_OWNER[sub]))
    : initGoals.map((g) => SUB_SCENARIO_PROMPT[g].options[0].id);

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [goals, setGoals] = useState<PrimaryGoal[]>(initGoals);
  const [subScenarios, setSubScenarios] = useState<SubScenario[]>(
    initSubs.length ? initSubs : [SUB_SCENARIO_PROMPT[initGoals[0]].options[0].id],
  );
  const [budget, setBudget] = useState<AdvisorBudget>(initial?.budget ?? "low");
  const [environment, setEnvironment] = useState<AdvisorEnvironment>(initial?.environment ?? "proxy_cn_pay");
  const [concerns, setConcerns] = useState<AdvisorConcern[]>(initial?.concerns ?? []);
  const [customNote, setCustomNote] = useState(initial?.customNote ?? "");
  const [enhanceWithAi, setEnhanceWithAi] = useState(initial?.enhanceWithAi ?? true);

  const progressPct = (step / 5) * 100;

  function toggleGoal(goal: PrimaryGoal) {
    setGoals((prev) => {
      if (prev.includes(goal)) {
        if (prev.length <= 1) return prev;
        const nextGoals = prev.filter((item) => item !== goal);
        setSubScenarios((prevSubs) => {
          const filtered = prevSubs.filter((s) => nextGoals.includes(SUB_SCENARIO_OWNER[s]));
          return filtered.length ? filtered : [SUB_SCENARIO_PROMPT[nextGoals[0]].options[0].id];
        });
        return nextGoals;
      }
      const nextGoals = [...prev, goal];
      const defaultSub = SUB_SCENARIO_PROMPT[goal].options[0].id;
      setSubScenarios((prevSubs) => (prevSubs.includes(defaultSub) ? prevSubs : [...prevSubs, defaultSub]));
      return nextGoals;
    });
  }

  function toggleSubScenario(sub: SubScenario) {
    setSubScenarios((prev) => {
      if (prev.includes(sub)) {
        return prev.length > 1 ? prev.filter((item) => item !== sub) : prev;
      }
      return [...prev, sub];
    });
  }

  function pickBudget(nextBudget: AdvisorBudget) {
    setBudget(nextBudget);
    setStep(4);
  }

  function pickEnvironment(nextEnv: AdvisorEnvironment) {
    setEnvironment(nextEnv);
    setStep(5);
  }

  function toggleConcern(id: AdvisorConcern) {
    setConcerns((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function finish() {
    if (busy) return;
    const cleanSubs = subScenarios.filter((s) => goals.includes(SUB_SCENARIO_OWNER[s]));
    onComplete({
      goals,
      subScenarios: cleanSubs.length ? cleanSubs : [SUB_SCENARIO_PROMPT[goals[0]].options[0].id],
      budget,
      environment,
      concerns,
      customNote: customNote.trim(),
      enhanceWithAi: aiEnabled && enhanceWithAi,
      bypassCache: false,
    });
  }

  const goalsSummary = goals.length <= 2 ? goals.map(labelOfGoal).join(" + ") : `${labelOfGoal(goals[0])} 等 ${goals.length} 项`;
  const budgetLabel = ADVISOR_BUDGETS.find((b) => b.id === budget)?.label ?? "";
  const envLabel = ADVISOR_ENVIRONMENTS.find((e) => e.id === environment)?.label ?? "";

  return (
    <Modal title="AI 选型向导 · 找到最适合你的组合" size="wide" onClose={() => { if (!busy) onClose(); }}>
      <div className={styles.wizardBody}>
        <div className={styles.wizardProgress}>
          <div className={styles.wizardProgressHead}>
            <span className={styles.wizardStepTag}>第 {step} / 5 步</span>
            <div className={styles.wizardCrumbs} aria-label="已选路径">
              {step > 1 && (
                <button type="button" className={styles.crumbBtn} onClick={() => setStep(1)}>
                  {goalsSummary}
                </button>
              )}
              {step > 2 && (
                <button type="button" className={styles.crumbBtn} onClick={() => setStep(2)}>
                  已选 {subScenarios.length} 个细分场景
                </button>
              )}
              {step > 3 && (
                <button type="button" className={styles.crumbBtn} onClick={() => setStep(3)}>
                  {budgetLabel}
                </button>
              )}
              {step > 4 && (
                <button type="button" className={styles.crumbBtn} onClick={() => setStep(4)}>
                  {envLabel}
                </button>
              )}
            </div>
          </div>
          <div className={styles.wizardTrack} role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={5}>
            <div className={styles.wizardFill} style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {step === 1 && (
          <div className={styles.wizardStage}>
            <div className={styles.wizardQuestion}>
              <h3>你平时都想拿 AI 做什么？（可多选）</h3>
              <p>可以同时勾选多个场景，下一步会自动展开对应细分项，并在结果里给出主力 + 互补搭配建议。</p>
            </div>
            <div className={styles.wizardChoiceList}>
              {PRIMARY_GOALS.map((item) => {
                const active = goals.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.wizardOption}
                    aria-pressed={active}
                    onClick={() => toggleGoal(item.id)}
                  >
                    <div className={styles.wizardOptionTop}>
                      <strong>{item.label}</strong>
                      <span className={`tag ${active ? "cyan" : ""}`}>
                        {active && <Check size={12} aria-hidden="true" />}
                        {active ? "已选" : item.badge}
                      </span>
                    </div>
                    <span>{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className={styles.wizardStage}>
            <div className={styles.wizardQuestion}>
              <h3>细化你的使用方式（可多选）</h3>
              <p>已为你展开所选用途对应的细分场景并预选常用项，可自由增减勾选。</p>
            </div>
            <div className={styles.wizardGroupList}>
              {goals.map((goal) => {
                const group = SUB_SCENARIO_PROMPT[goal];
                return (
                  <div key={goal} className={styles.wizardGroup}>
                    <div className={styles.wizardGroupHead}>
                      <strong>{group.title}</strong>
                      <span>{group.hint}</span>
                    </div>
                    <div className={styles.wizardChoiceStack}>
                      {group.options.map((opt) => {
                        const active = subScenarios.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            className={styles.wizardOption}
                            aria-pressed={active}
                            onClick={() => toggleSubScenario(opt.id)}
                          >
                            <div className={styles.wizardOptionTop}>
                              <strong>{opt.label}</strong>
                              <span className={`tag ${active ? "cyan" : ""}`}>
                                {active && <Check size={12} aria-hidden="true" />}
                                {active ? "已选" : "选择"}
                              </span>
                            </div>
                            <span>{opt.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className={styles.wizardStage}>
            <div className={styles.wizardQuestion}>
              <h3>你愿意每月在 AI 上花多少钱？</h3>
              <p>实话实说就行，零预算也有很稳的组合；点选后自动进入下一步。</p>
            </div>
            <div className={styles.wizardChoiceList}>
              {ADVISOR_BUDGETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.wizardOption}
                  aria-pressed={budget === item.id}
                  onClick={() => pickBudget(item.id)}
                >
                  <div className={styles.wizardOptionTop}>
                    <strong>{item.label}</strong>
                    <ArrowRight size={15} className={styles.wizardArrow} aria-hidden="true" />
                  </div>
                  <span>{item.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className={styles.wizardStage}>
            <div className={styles.wizardQuestion}>
              <h3>你的网络、支付与隐私底线是哪一种？</h3>
              <p>这一步直接决定「官订、按量中转、国产包月、还是本地部署」哪条路不踩坑。</p>
            </div>
            <div className={styles.wizardChoiceList}>
              {ADVISOR_ENVIRONMENTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.wizardOption}
                  aria-pressed={environment === item.id}
                  onClick={() => pickEnvironment(item.id)}
                >
                  <div className={styles.wizardOptionTop}>
                    <strong>{item.label}</strong>
                    <ArrowRight size={15} className={styles.wizardArrow} aria-hidden="true" />
                  </div>
                  <span>{item.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className={styles.wizardStage}>
            <div className={styles.wizardQuestion}>
              <h3>最后一步：你最在意哪些点？（可多选，也可跳过）</h3>
              <p>勾选你在意的坑或诉求，我们会据此调整避坑建议与买法推荐。</p>
            </div>

            <div className={styles.chipRow} role="group" aria-label="关注痛点">
              {ADVISOR_CONCERNS.map((item) => {
                const active = concerns.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.chipBtn}
                    aria-pressed={active}
                    onClick={() => toggleConcern(item.id)}
                  >
                    {active && <Check size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} aria-hidden="true" />}
                    {item.label}
                  </button>
                );
              })}
            </div>

            <label className="field">
              <span>补充一句具体场景或现有设备（可选）</span>
              <input
                value={customNote}
                maxLength={200}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="例如：主要写嵌入式 C 和 Python，平时也要读几十页英文手册，有 16GB 显卡"
              />
            </label>

            <div className={styles.wizardAiRow}>
              <label className="check-label">
                <input
                  type="checkbox"
                  disabled={!aiEnabled}
                  checked={aiEnabled && enhanceWithAi}
                  onChange={(e) => setEnhanceWithAi(e.target.checked)}
                />
                <span>
                  <Sparkles size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4, color: "var(--cyan)" }} aria-hidden="true" />
                  默认同步生成站点 AI 深度点评
                </span>
              </label>
              <span className="secondary-text">
                {aiEnabled ? `今日剩余 ${aiRemainingToday} 次（先秒出规则方案，再自动补全 AI 点评）` : "站长暂未开启站点 AI，将直接生成完整规则与横评报告"}
              </span>
            </div>

            {error && <p className="notice" role="alert">{error}</p>}
          </div>
        )}

        <div className={styles.wizardFooter}>
          {step > 1 ? (
            <button type="button" className="button" disabled={busy} onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)}>
              <ArrowLeft size={15} aria-hidden="true" />
              上一步
            </button>
          ) : (
            <span className="secondary-text">支持多选，选完点右侧「下一步」</span>
          )}

          {step === 1 && (
            <button type="button" className="button primary" onClick={() => setStep(2)}>
              下一步（已选 {goals.length} 项）<ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
          {step === 2 && (
            <button type="button" className="button primary" onClick={() => setStep(3)}>
              下一步（已选 {subScenarios.length} 项）<ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
          {(step === 3 || step === 4) && (
            <button type="button" className="button ghost" onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5)}>
              保持当前项继续 <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
          {step === 5 && (
            <button type="button" className="button primary" disabled={busy} onClick={finish}>
              <Sparkles size={15} aria-hidden="true" />
              {busy ? "正在生成专属方案…" : aiEnabled && enhanceWithAi ? "生成方案并 AI 深度点评" : "生成我的专属方案"}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
