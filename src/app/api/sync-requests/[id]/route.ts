import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { latestSyncRequest } from "@/db/repositories";

export const GET = withWorkspace(async (_request, { params }: { params: Promise<{ id: string }> }) => {
  const row = latestSyncRequest(Number((await params).id));
  return row ? NextResponse.json({ request: row }) : NextResponse.json({ error: "刷新请求不存在" }, { status: 404 });
});
