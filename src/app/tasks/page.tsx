"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Check, Edit3, Filter, Plus, Repeat2, SkipForward, Trash2 } from "lucide-react";
import { ClientPage, apiRequest, useApi } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import type { Task, TaskItem } from "@/lib/types";

interface TaskResponse { tasks: Task[]; }
interface TaskWindowResponse { today?: string; tasks: TaskItem[]; }
const days = [[1, "一"], [2, "二"], [3, "三"], [4, "四"], [5, "五"], [6, "六"], [7, "日"]] as const;
const blank = { title: "", type: "deadline" as Task["type"], dueDate: "", dueTime: "", weekdays: [] as number[], priority: 2, notes: "" };

export default function TasksPage() {
  const list = useApi<TaskResponse>("/api/tasks", { tasks: [] });
  const [view, setView] = useState<"all" | "deadline" | "weekly">("all");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [form, setForm] = useState(blank);
  const [message, setMessage] = useState("");
  const upcoming = useApi<TaskWindowResponse>("/api/tasks?window=next7", { tasks: [] });
  const filtered = useMemo(() => list.data.tasks.filter((task) => view === "all" || task.type === view), [list.data.tasks, view]);
  const openCreate = () => {
    setEditing(null);
    setForm({ ...blank, dueDate: upcoming.data.today || "" });
    setModal(true);
  };
  const openEdit = (task: Task) => { setEditing(task); setForm({ title: task.title, type: task.type, dueDate: task.dueDate || "", dueTime: task.dueTime || "", weekdays: task.weekdays, priority: task.priority, notes: task.notes }); setModal(true); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      if (form.type === "deadline" && !form.dueDate) throw new Error("截止日任务需要日期");
      if (form.type === "weekly" && form.weekdays.length === 0) throw new Error("每周任务至少选择一天");
      const body = { ...form, dueDate: form.type === "deadline" ? form.dueDate : null, dueTime: form.dueTime || null, weekdays: form.type === "weekly" ? form.weekdays : [] };
      if (editing) await apiRequest(`/api/tasks/${editing.id}`, { method: "PATCH", body: JSON.stringify(body) });
      else await apiRequest("/api/tasks", { method: "POST", body: JSON.stringify(body) });
      setModal(false); await Promise.all([list.refresh(), upcoming.refresh()]); setMessage(editing ? "任务已更新" : "任务已创建");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
  };
  const remove = async (task: Task) => {
    if (!window.confirm(`归档“${task.title}”？`)) return;
    try { await apiRequest(`/api/tasks/${task.id}`, { method: "DELETE" }); await list.refresh(); setMessage("任务已归档"); } catch (error) { setMessage(error instanceof Error ? error.message : "归档失败"); }
  };
  const status = async (item: TaskItem, value: "done" | "skipped" | "pending") => {
    try { await apiRequest(`/api/tasks/${item.id}/occurrence`, { method: "POST", body: JSON.stringify({ date: item.occurrenceDate, status: value }) }); await upcoming.refresh(); } catch (error) { setMessage(error instanceof Error ? error.message : "更新失败"); }
  };
  return <ClientPage><div className="topbar"><div><div className="eyebrow">Task system</div><h1>任务安排</h1><p className="topbar-copy">截止日任务和每周固定任务分开管理，每一次完成都有记录。</p></div><button className="button primary" onClick={openCreate}><Plus size={15} />新建任务</button></div>
    <div className="page-grid"><section className="panel"><div className="panel-header"><div className="filters"><button className={`filter ${view === "all" ? "active" : ""}`} onClick={() => setView("all")}><Filter size={13} />全部</button><button className={`filter ${view === "deadline" ? "active" : ""}`} onClick={() => setView("deadline")}><CalendarDays size={13} />截止日</button><button className={`filter ${view === "weekly" ? "active" : ""}`} onClick={() => setView("weekly")}><Repeat2 size={13} />每周</button></div><span className="status-chip">{filtered.length} 项</span></div>{filtered.length ? <div className="table-wrap"><table><thead><tr><th>任务</th><th>类型</th><th>日期/重复</th><th>优先级</th><th aria-label="操作" /></tr></thead><tbody>{filtered.map((task) => <tr key={task.id}><td><strong>{task.title}</strong>{task.notes && <div className="secondary">{task.notes}</div>}</td><td>{task.type === "weekly" ? <span className="tag cyan"><Repeat2 size={11} /> 每周</span> : <span className="tag"><CalendarDays size={11} /> 截止日</span>}</td><td className="secondary">{task.type === "weekly" ? `每周 ${task.weekdays.map((day) => days.find(([value]) => value === day)?.[1]).join("、")}` : `${task.dueDate || "未设置"}${task.dueTime ? ` ${task.dueTime}` : ""}`}</td><td>{task.priority === 1 ? "高" : task.priority === 2 ? "中" : "低"}</td><td><div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}><button className="icon-button" onClick={() => openEdit(task)} title="编辑"><Edit3 size={14} /></button><button className="icon-button" onClick={() => void remove(task)} title="归档"><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div> : <div className="empty">还没有任务。</div>}</section>
      <section className="panel"><div className="panel-header"><div><h2>未来 7 天</h2><p>逐次完成或跳过，不会改变周期规则。</p></div><span className="status-chip">{upcoming.data.tasks.filter((item) => item.occurrenceStatus === "pending").length} 待完成</span></div>{upcoming.data.tasks.length ? <div className="panel-body">{upcoming.data.tasks.map((item) => <div className="task-row" key={`${item.id}:${item.occurrenceDate}`}><button className={`task-check ${item.occurrenceStatus === "done" ? "done" : ""}`} onClick={() => void status(item, item.occurrenceStatus === "pending" ? "done" : "pending")} aria-label="切换完成状态">{item.occurrenceStatus === "done" && <Check size={14} />}</button><div className="task-main"><div className={`task-title ${item.occurrenceStatus === "done" ? "done" : item.occurrenceStatus === "skipped" ? "skipped" : ""}`}>{item.title}</div><div className="task-meta"><span className="tag">{item.occurrenceDate}</span>{item.type === "weekly" && <span className="tag cyan">每周</span>}{item.occurrenceStatus === "skipped" && <span className="tag">本次已跳过</span>}</div></div>{item.type === "weekly" && item.occurrenceStatus === "pending" && <button className="icon-button" onClick={() => void status(item, "skipped")} title="跳过本次"><SkipForward size={14} /></button>}</div>)}</div> : <div className="empty">未来 7 天没有安排。</div>}</section></div>
    {modal && <Modal title={editing ? "编辑任务" : "新建任务"} onClose={() => setModal(false)}><form className="form" onSubmit={submit}><div className="field"><label>任务标题</label><input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="例如：提交周报" autoFocus /></div><div className="field"><label>任务类型</label><div className="filters"><button type="button" disabled={Boolean(editing)} className={`filter ${form.type === "deadline" ? "active" : ""}`} onClick={() => setForm({ ...form, type: "deadline" })}>截止日任务</button><button type="button" disabled={Boolean(editing)} className={`filter ${form.type === "weekly" ? "active" : ""}`} onClick={() => setForm({ ...form, type: "weekly" })}>每周固定任务</button></div></div>{form.type === "deadline" ? <div className="form-row"><div className="field"><label>截止日期</label><input type="date" required value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></div><div className="field"><label>截止时间（可选）</label><input type="time" value={form.dueTime} onChange={(event) => setForm({ ...form, dueTime: event.target.value })} /></div></div> : <div className="field"><label>重复日（可多选）</label><div className="check-list">{days.map(([value, label]) => <button type="button" className={`day-toggle ${form.weekdays.includes(value) ? "selected" : ""}`} key={value} onClick={() => setForm({ ...form, weekdays: form.weekdays.includes(value) ? form.weekdays.filter((day) => day !== value) : [...form.weekdays, value].sort() })}>周{label}</button>)}</div></div>}<div className="form-row"><div className="field"><label>优先级</label><select value={form.priority} onChange={(event) => setForm({ ...form, priority: Number(event.target.value) })}><option value={1}>高</option><option value={2}>中</option><option value={3}>低</option></select></div><div className="field"><label>提醒时间（可选）</label><input type="time" value={form.dueTime} onChange={(event) => setForm({ ...form, dueTime: event.target.value })} /></div></div><div className="field"><label>备注</label><textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></div><div className="form-actions"><button type="button" className="button" onClick={() => setModal(false)}>取消</button><button className="button primary">{editing ? "保存修改" : "创建任务"}</button></div></form></Modal>}
    {message && <button className="toast" onClick={() => setMessage("")}>{message}</button>}
  </ClientPage>;
}
