"use client";

import { Check, CircleAlert, Clock3, Repeat2, SkipForward } from "lucide-react";
import type { TaskItem } from "@/lib/types";

function dateLabel(date: string, today: string): { label: string; className: string } {
  if (date < today) return { label: "已逾期", className: "danger" };
  if (date === today) return { label: "今天", className: "warn" };
  return { label: date.slice(5).replace("-", "/"), className: "" };
}

export function TaskList({ tasks, today, onStatus }: { tasks: TaskItem[]; today: string; onStatus: (task: TaskItem, status: "done" | "skipped" | "pending") => void }) {
  if (tasks.length === 0) return <div className="empty">今天没有待办，保留一点空白给真正重要的事。</div>;
  const sorted = [...tasks].sort((a, b) => {
    const aDone = a.occurrenceStatus !== "pending";
    const bDone = b.occurrenceStatus !== "pending";
    if (aDone !== bDone) return aDone ? 1 : -1;
    if (a.occurrenceDate !== b.occurrenceDate) return a.occurrenceDate.localeCompare(b.occurrenceDate);
    return a.priority - b.priority;
  });
  return <div className="panel-body">{sorted.map((task) => {
    const date = dateLabel(task.occurrenceDate, today);
    return <div className="task-row" key={`${task.id}:${task.occurrenceDate}`}>
      <button className={`task-check${task.occurrenceStatus === "done" ? " done" : ""}`} onClick={() => onStatus(task, task.occurrenceStatus === "pending" ? "done" : "pending")} aria-label={task.occurrenceStatus === "done" ? "撤销完成" : task.occurrenceStatus === "skipped" ? "撤销跳过" : "标记完成"}>
        {task.occurrenceStatus === "done" && <Check size={14} strokeWidth={3} />}
      </button>
      <div className="task-main">
        <div className={`task-title${task.occurrenceStatus === "done" ? " done" : task.occurrenceStatus === "skipped" ? " skipped" : ""}`}>{task.title}</div>
        <div className="task-meta">
          <span className={`tag ${date.className}`}>{date.label}</span>
          {task.type === "weekly" ? <span className="tag cyan"><Repeat2 size={11} /> 每周</span> : <span className="tag"><Clock3 size={11} /> 截止</span>}
          {task.occurrenceStatus === "skipped" && <span className="tag">本次已跳过</span>}
          {task.priority === 1 && <span className="tag danger"><CircleAlert size={11} /> 高优先级</span>}
          {task.dueTime && <span>{task.dueTime}</span>}
        </div>
      </div>
      {task.type === "weekly" && task.occurrenceStatus === "pending" && <button className="icon-button" onClick={() => onStatus(task, "skipped")} title="跳过本次"><SkipForward size={14} /></button>}
    </div>;
  })}</div>;
}
