import { NextResponse } from "next/server";
import { getDb } from "@/db/client";

export function GET() {
  try {
    getDb().prepare("SELECT 1").get();
    return NextResponse.json({ status: "ok", service: "ai-workbench" });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
