import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { createTask, listTaskItems, listTasks } from "@/db/repositories";
import { assertSameOrigin, isCalendarDate, taskSchema } from "@/lib/validation";
import { todayInTimezone } from "@/lib/time";

export const GET = withWorkspace((request) => {
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (url.searchParams.get("window") === "next7") {
    const start = todayInTimezone();
    const endDate = new Date(`${start}T12:00:00Z`);
    endDate.setUTCDate(endDate.getUTCDate() + 6);
    return NextResponse.json({ today: start, tasks: listTaskItems(start, endDate.toISOString().slice(0, 10)) });
  }
  if (from && to) {
    if (!isCalendarDate(from) || !isCalendarDate(to)) return NextResponse.json({ error: "日期无效" }, { status: 400 });
    const start = Date.parse(`${from}T00:00:00Z`);
    const end = Date.parse(`${to}T00:00:00Z`);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end - start > 366 * 86_400_000) return NextResponse.json({ error: "日期范围无效或超过一年" }, { status: 400 });
    return NextResponse.json({ tasks: listTaskItems(from, to) });
  }
  return NextResponse.json({ tasks: listTasks() });
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const input = taskSchema.parse(await request.json());
    if (input.type === "deadline" && !input.dueDate) throw new Error("截止日任务需要截止日期");
    if (input.type === "weekly" && input.weekdays.length === 0) throw new Error("每周任务至少选择一天");
    return NextResponse.json({ task: createTask(input) }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});
