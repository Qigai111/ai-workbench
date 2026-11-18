import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { getTask, setTaskOccurrence } from "@/db/repositories";
import { assertSameOrigin } from "@/lib/validation";
import { z } from "zod";

const schema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "日期无效"), status: z.enum(["done", "skipped", "pending"]) });

export const POST = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    assertSameOrigin(request);
    const taskId = Number((await params).id);
    if (!getTask(taskId)) return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    const input = schema.parse(await request.json());
    setTaskOccurrence(taskId, input.date, input.status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});
