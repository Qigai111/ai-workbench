import { NextResponse } from "next/server";
import { recentSyncRuns } from "@/db/repositories";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return NextResponse.json({ runs: recentSyncRuns(Number((await params).id)) });
}
