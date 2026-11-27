"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { bodyLabel, informationKinds, isKnowledgeKind, resourceKinds, type LibraryEntry, type LibraryFields, type LibraryKind } from "@/lib/library";

interface EditorProps {
  entry: LibraryEntry | null;
  initialKind: LibraryKind;
  initialChannel?: string;
  channels: string[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (fields: LibraryFields) => void;
}

export function LibraryEditor({ entry, initialKind, initialChannel, channels, busy, error, onClose, onSave }: EditorProps) {
  const [kind, setKind] = useState(entry?.kind ?? initialKind);
  const channel = kind === "channel";
  const optionalBody = kind === "link" || kind === "skill";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    onSave({ kind, title: text("title"), body: text("body"), url: text("url"), tags: text("tags"), tool: text("tool"),
      version: text("version"), license: text("license"), task: text("task"), model: text("model"), channel: text("channel"),
      outcome: text("outcome"), promptExample: text("promptExample"), pricing: text("pricing"), region: text("region") });
  }

  return <Modal title={entry ? "编辑条目" : "新建条目"} onClose={onClose}>
    <form className="form" onSubmit={submit}>
      <div className="form-row"><div className="field"><label htmlFor="entry-kind">类型</label><select id="entry-kind" value={kind} onChange={(event) => setKind(event.target.value as LibraryKind)}>
        <optgroup label="资料与经验">{Object.entries(resourceKinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
        <optgroup label="团队动态">{Object.entries(informationKinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
      </select></div><label className="field">{channel ? "渠道名称" : "标题"}<input name="title" defaultValue={entry?.title} maxLength={120} required /></label></div>
      {Object.hasOwn(resourceKinds, kind) && <>
        <label className="field">适用任务<input name="task" defaultValue={entry?.task} required={isKnowledgeKind(kind)} maxLength={300} placeholder="例如把会议记录整理成行动清单" /></label>
        <div className="form-row"><label className="field">适用工具<input name="tool" defaultValue={entry?.tool} maxLength={100} placeholder="例如 ChatGPT、Codex" /></label>
          <label className="field">模型<input name="model" defaultValue={entry?.model} maxLength={100} placeholder="可留空" /></label></div>
        {!channel && <label className="field">使用渠道<input name="channel" list="known-channels" defaultValue={entry?.channel ?? initialChannel} maxLength={160} placeholder="输入或选择已有渠道名称" /></label>}
        <datalist id="known-channels">{channels.map((name) => <option key={name} value={name} />)}</datalist>
      </>}
      <label className="field">{channel ? "服务入口网址" : kind === "skill" ? "源码地址" : "来源链接"}<input name="url" type="url" defaultValue={entry?.url} maxLength={1000} required={channel || optionalBody} placeholder="https://" /></label>
      <label className="field">{bodyLabel(kind)}{optionalBody && "（可选）"}<textarea name="body" rows={5} defaultValue={entry?.body} maxLength={20_000} required={!optionalBody} /></label>
      {(kind === "case" || kind === "guide") && <>
        <label className="field">示例提示词（可选）<textarea name="promptExample" rows={3} defaultValue={entry?.promptExample} maxLength={4000} placeholder="用占位符代替客户名称、原始记录等私人信息" /></label>
        <label className="field">{kind === "guide" ? "结果检查方法（可选）" : "实际效果与经验"}<textarea name="outcome" rows={3} defaultValue={entry?.outcome} maxLength={4000} required={kind === "case"} /></label>
      </>}
      {channel && <div className="form-row"><label className="field">费用说明<input name="pricing" defaultValue={entry?.pricing} maxLength={500} placeholder="金额、币种和账期，未知可留空" /></label>
        <label className="field">地区与使用条件<input name="region" defaultValue={entry?.region} maxLength={500} placeholder="地区、开通条件，未知可留空" /></label></div>}
      {kind === "skill" && <div className="form-row"><label className="field">版本<input name="version" defaultValue={entry?.version} maxLength={60} /></label>
        <label className="field">许可证<input name="license" defaultValue={entry?.license} maxLength={100} placeholder="例如 MIT" /></label></div>}
      <label className="field">标签<input name="tags" defaultValue={entry?.tags} maxLength={160} placeholder="例如 编程，文档" /></label>
      <p className="secondary-text">{entry?.publishedAt ? "保存后，已登录的团队成员会看到本次修改。" : "保存后仅自己可见，可在「我的条目」发布到团队。"}</p>
      {error && <p className="notice page-error" role="alert">{error}</p>}
      <div className="form-actions"><button className="button primary" disabled={busy}>{busy ? "保存中…" : entry?.publishedAt ? "保存到团队" : "保存私有"}</button></div>
    </form>
  </Modal>;
}
