import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { recentSyncRuns } from "@/db/repositories";

export const GET = withWorkspace(async (_request, { params }: { params: Promise<{ id: string }> }) => {
  return NextResponse.json({ runs: recentSyncRuns(Number((await params).id)) });
});
