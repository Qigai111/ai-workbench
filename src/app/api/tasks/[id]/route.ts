import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { archiveTask, getTask, updateTask } from "@/db/repositories";
import { assertSameOrigin, taskPatchSchema } from "@/lib/validation";

export const GET = withWorkspace(async (_request, { params }: { params: Promise<{ id: string }> }) => {
  const task = getTask(Number((await params).id));
  return task ? NextResponse.json({ task }) : NextResponse.json({ error: "任务不存在" }, { status: 404 });
});

export const PATCH = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const input = taskPatchSchema.parse(await request.json());
    const id = Number((await params).id);
    const current = getTask(id);
    if (!current) return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    const candidate = { ...current, ...input };
    if (candidate.type === "deadline" && !candidate.dueDate) throw new Error("截止日任务需要截止日期");
    if (candidate.type === "weekly" && (!candidate.weekdays || candidate.weekdays.length === 0)) throw new Error("每周任务至少选择一天");
    const task = updateTask(id, input);
    return task ? NextResponse.json({ task }) : NextResponse.json({ error: "任务不存在" }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});

export const DELETE = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    archiveTask(Number((await params).id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "删除失败" }, { status: 400 });
  }
});
