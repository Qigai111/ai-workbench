"use client";

import { useState, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { apiRequest, useApi } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import { bodyLabel, informationKinds, isKnowledgeKind, resourceKinds, type LibraryEntry, type LibraryFields, type LibraryKind } from "@/lib/library";
import styles from "@/app/(workbench)/discover/discover.module.css";

interface EditorProps {
  entry: LibraryEntry | null;
  initialKind: LibraryKind;
  initialChannel?: string;
  initialDraft?: Partial<LibraryFields>;
  lockKind?: LibraryKind;
  channels: string[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (fields: LibraryFields) => void;
}

interface SiteAiMiniStatus {
  enabled: boolean;
  remainingToday: number;
}

const extractableKinds = new Set<LibraryKind>(["skill", "channel", "case", "guide", "release"]);

export function LibraryEditor({
  entry,
  initialKind,
  initialChannel,
  initialDraft,
  lockKind,
  channels,
  busy,
  error,
  onClose,
  onSave,
}: EditorProps) {
  const [kind, setKind] = useState<LibraryKind>(lockKind ?? entry?.kind ?? initialDraft?.kind ?? initialKind);
  const [draft, setDraft] = useState<Partial<LibraryFields>>(() => ({
    title: entry?.title ?? initialDraft?.title ?? "",
    body: entry?.body ?? initialDraft?.body ?? "",
    url: entry?.url ?? initialDraft?.url ?? "",
    tags: entry?.tags ?? initialDraft?.tags ?? "",
    tool: entry?.tool ?? initialDraft?.tool ?? "",
    version: entry?.version ?? initialDraft?.version ?? "",
    license: entry?.license ?? initialDraft?.license ?? "",
    task: entry?.task ?? initialDraft?.task ?? "",
    model: entry?.model ?? initialDraft?.model ?? "",
    channel: entry?.channel ?? initialDraft?.channel ?? initialChannel ?? "",
    outcome: entry?.outcome ?? initialDraft?.outcome ?? "",
    promptExample: entry?.promptExample ?? initialDraft?.promptExample ?? "",
    pricing: entry?.pricing ?? initialDraft?.pricing ?? "",
    region: entry?.region ?? initialDraft?.region ?? "",
  }));
  const [formKey, setFormKey] = useState(0);
  const [rawSource, setRawSource] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractNotice, setExtractNotice] = useState("");
  const [extractError, setExtractError] = useState("");

  const aiStatus = useApi<SiteAiMiniStatus>("/api/site-ai/config", { enabled: false, remainingToday: 0 });
  const canExtract = aiStatus.data.enabled && extractableKinds.has(kind);

  const channel = kind === "channel";
  const optionalBody = kind === "link" || kind === "skill";

  async function runAiExtract() {
    if (extracting || !rawSource.trim()) return;
    setExtracting(true);
    setExtractError("");
    setExtractNotice("");
    try {
      const result = await apiRequest<{ fields: Partial<LibraryFields>; remainingToday: number }>("/api/ai/extract", {
        method: "POST",
        body: JSON.stringify({ targetKind: kind, rawText: rawSource.trim() }),
      });
      setDraft((prev) => ({
        ...prev,
        ...Object.fromEntries(
          Object.entries(result.fields).filter(([, value]) => typeof value === "string" && value.trim().length > 0),
        ),
      }));
      setFormKey((k) => k + 1);
      setExtractNotice(`已由站点 AI 自动提取并填入表单（今日剩余 ${result.remainingToday} 次），请核对后再保存。`);
    } catch (cause) {
      setExtractError(cause instanceof Error ? cause.message : "AI 提取失败");
    } finally {
      setExtracting(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    onSave({
      kind,
      title: text("title"),
      body: text("body"),
      url: text("url"),
      tags: text("tags"),
      tool: text("tool"),
      version: text("version"),
      license: text("license"),
      task: text("task"),
      model: text("model"),
      channel: text("channel"),
      outcome: text("outcome"),
      promptExample: text("promptExample"),
      pricing: text("pricing"),
      region: text("region"),
    });
  }

  return (
    <Modal title={entry ? "编辑条目" : lockKind === "skill" ? "新建 Skill" : lockKind === "channel" ? "新建便宜渠道" : "新建条目"} onClose={onClose}>
      {canExtract && (
        <details className={styles.aiExtractBox} style={{ marginBottom: 14 }}>
          <summary>
            <Sparkles size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} aria-hidden="true" />
            AI 一键整理入库（粘贴原文自动填表 · 今日剩余 {aiStatus.data.remainingToday} 次）
          </summary>
          <textarea
            rows={4}
            maxLength={8000}
            value={rawSource}
            onChange={(e) => setRawSource(e.target.value)}
            placeholder={
              kind === "channel"
                ? "粘贴官方套餐页说明、中转站介绍或群聊推荐文本，AI 将自动提取渠道名称、费用说明、地区条件和开通步骤…"
                : kind === "skill"
                  ? "粘贴一段工作流说明、README 或原始提示词，AI 将帮你整理成标准 Skill 标题、适用场景、工具和 SKILL.md 草案…"
                  : "粘贴原始内容或公告说明，AI 将自动提炼标题、摘要与结构化字段…"
            }
          />
          {extractError && <p className="notice" role="alert">{extractError}</p>}
          {extractNotice && <p className="secondary-text" role="status">{extractNotice}</p>}
          <div className="form-actions">
            <button type="button" className="button small primary" disabled={extracting || !rawSource.trim()} onClick={() => void runAiExtract()}>
              <Sparkles size={14} aria-hidden="true" />
              {extracting ? "AI 整理中…" : "提取并回填表单"}
            </button>
          </div>
        </details>
      )}

      <form key={formKey} className="form" onSubmit={submit}>
        <div className="form-row">
          {!lockKind && (
            <div className="field">
              <label htmlFor="entry-kind">类型</label>
              <select id="entry-kind" value={kind} onChange={(event) => setKind(event.target.value as LibraryKind)}>
                <optgroup label="资料与经验">
                  {Object.entries(resourceKinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </optgroup>
                <optgroup label="团队动态">
                  {Object.entries(informationKinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </optgroup>
              </select>
            </div>
          )}
          <label className="field">
            {channel ? "渠道名称" : "标题"}
            <input name="title" defaultValue={draft.title} maxLength={120} required />
          </label>
        </div>

        {Object.hasOwn(resourceKinds, kind) && (
          <>
            <label className="field">
              适用任务
              <input name="task" defaultValue={draft.task} required={isKnowledgeKind(kind)} maxLength={300} placeholder="例如把会议记录整理成行动清单" />
            </label>
            <div className="form-row">
              <label className="field">
                适用工具
                <input name="tool" defaultValue={draft.tool} maxLength={100} placeholder="例如 Antigravity、Claude Code、Codex" />
              </label>
              <label className="field">
                模型
                <input name="model" defaultValue={draft.model} maxLength={100} placeholder="可留空" />
              </label>
            </div>
            {!channel && (
              <label className="field">
                使用渠道
                <input name="channel" list="known-channels" defaultValue={draft.channel} maxLength={160} placeholder="输入或选择已有渠道名称" />
              </label>
            )}
            <datalist id="known-channels">{channels.map((name) => <option key={name} value={name} />)}</datalist>
          </>
        )}

        <label className="field">
          {channel ? "服务入口网址" : kind === "skill" ? "源码地址（与下方内容至少填一项）" : "来源链接"}
          <input name="url" type="url" defaultValue={draft.url} maxLength={1000} required={channel || kind === "link"} placeholder="https://" />
        </label>

        <label className="field">
          {bodyLabel(kind)}
          {optionalBody && kind !== "skill" && "（可选）"}
          <textarea name="body" rows={kind === "skill" ? 8 : 5} defaultValue={draft.body} maxLength={60_000} required={!optionalBody} />
        </label>

        {(kind === "case" || kind === "guide" || kind === "skill") && (
          <>
            <label className="field">
              {kind === "skill" ? "效果演示 · 触发指令 / 用户输入示例（可选）" : "示例提示词（可选）"}
              <textarea
                name="promptExample"
                rows={3}
                defaultValue={draft.promptExample}
                maxLength={4000}
                placeholder={
                  kind === "skill"
                    ? "例如：收工，帮我把今天的改动和下一步写进 HANDOFF.md，方便明天换工具继续"
                    : "用占位符代替客户名称、原始记录等私人信息"
                }
              />
            </label>
            <label className="field">
              {kind === "skill" ? "效果演示 · 产出效果预览（可选）" : kind === "guide" ? "结果检查方法（可选）" : "实际效果与经验"}
              <textarea
                name="outcome"
                rows={kind === "skill" ? 6 : 3}
                defaultValue={draft.outcome}
                maxLength={4000}
                required={kind === "case"}
                placeholder={
                  kind === "skill"
                    ? "粘贴启用该 Skill 后的真实输出样例或对比效果，成员在仓库里点「效果演示」即可直观预览"
                    : undefined
                }
              />
            </label>
          </>
        )}

        {channel && (
          <div className="form-row">
            <label className="field">
              费用说明
              <input name="pricing" defaultValue={draft.pricing} maxLength={500} placeholder="金额、币种和账期，如 ¥29/月 或 0.8 折中转" />
            </label>
            <label className="field">
              地区与使用条件
              <input name="region" defaultValue={draft.region} maxLength={500} placeholder="国内直连/需代理、微信支付宝/外币卡" />
            </label>
          </div>
        )}

        {kind === "skill" && (
          <div className="form-row">
            <label className="field">
              版本
              <input name="version" defaultValue={draft.version} maxLength={60} placeholder="例如 1.0.0" />
            </label>
            <label className="field">
              许可证
              <input name="license" defaultValue={draft.license} maxLength={100} placeholder="例如 MIT" />
            </label>
          </div>
        )}

        <label className="field">
          标签
          <input name="tags" defaultValue={draft.tags} maxLength={160} placeholder="例如 编程，代码审查，省钱" />
        </label>

        <p className="secondary-text">
          {entry?.publishedAt ? "保存后，已登录的团队成员会看到本次修改。" : "保存后仅自己可见，可在「我的条目」中发布给团队。"}
        </p>
        {error && <p className="notice page-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button primary" disabled={busy}>
            {busy ? "保存中…" : entry?.publishedAt ? "保存到团队" : "保存私有"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
