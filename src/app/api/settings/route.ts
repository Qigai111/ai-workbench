import { NextResponse } from "next/server";
import { withWorkspace } from "@/lib/auth";
import { getSettings, updateSettings } from "@/db/repositories";
import { assertSameOrigin } from "@/lib/validation";
import { z } from "zod";

const settingsSchema = z.object({ syncIntervalMinutes: z.coerce.number().int().min(1).max(1440) });

export const GET = withWorkspace(() => {
  return NextResponse.json({ settings: { timezone: process.env.AIW_TIMEZONE || "Asia/Shanghai", syncIntervalMinutes: process.env.AIW_SYNC_INTERVAL_MINUTES || "10", ...getSettings() } });
});

export const PATCH = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const body = settingsSchema.parse(await request.json());
    const settings = updateSettings({ syncIntervalMinutes: String(body.syncIntervalMinutes) });
    return NextResponse.json({ settings: { timezone: process.env.AIW_TIMEZONE || "Asia/Shanghai", ...settings } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "请求无效" }, { status: 400 });
  }
});
