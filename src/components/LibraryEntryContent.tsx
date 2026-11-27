import { ArrowUpRight } from "lucide-react";
import { bodyLabel, libraryKinds, type LibraryEntry } from "@/lib/library";
import { CopyLibraryText } from "@/components/CopyLibraryText";

const dateFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short" });

export function EntryByline({ entry, mine = false }: { entry: LibraryEntry; mine?: boolean }) {
  return <div className="library-meta"><span className="tag">{libraryKinds[entry.kind]}</span>
    <span>{entry.author}</span><time dateTime={entry.updatedAt}>更新于 {dateFormat.format(new Date(entry.updatedAt))}（北京时间）</time>
    {mine && <span className="tag">{entry.publishedAt ? "团队可见" : "私有"}</span>}
  </div>;
}

export function EntrySource({ entry }: { entry: LibraryEntry }) {
  if (!entry.url) return null;
  const label = entry.kind === "channel" ? "打开服务入口" : entry.kind === "skill" ? "打开源码" : "打开来源链接";
  return <a className="button small" href={entry.url} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={14} aria-hidden="true" /></a>;
}

export function LibraryEntryContent({ entry }: { entry: LibraryEntry }) {
  const fields = [
    ["适用任务", entry.task], ["适用工具", entry.tool], ["模型", entry.model], ["使用渠道", entry.channel],
    ["版本", entry.version], ["许可证", entry.license], [bodyLabel(entry.kind), entry.body],
    [entry.kind === "guide" ? "结果检查方法" : "实际效果与经验", entry.outcome],
    ["费用说明", entry.pricing || (entry.kind === "channel" ? "未知" : "")],
    ["地区与使用条件", entry.region || (entry.kind === "channel" ? "未知" : "")],
  ];
  return <dl className="library-content">{fields.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    {entry.promptExample && <div><dt>示例提示词</dt><dd>{entry.promptExample}</dd><dd><CopyLibraryText text={entry.promptExample} label="复制提示词" /></dd></div>}
  </dl>;
}

export function EntryCopyAction({ entry }: { entry: LibraryEntry }) {
  return entry.body && ["prompt", "template", "skill"].includes(entry.kind) ? <CopyLibraryText text={entry.body} label="复制内容" /> : null;
}
