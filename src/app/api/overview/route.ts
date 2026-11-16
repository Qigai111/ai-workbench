import { NextResponse } from "next/server";
import { listAccounts, listSubscriptions, listTaskItems } from "@/db/repositories";
import { todayInTimezone } from "@/lib/time";

function addDays(date: string, amount: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function GET() {
  const today = todayInTimezone();
  const tasks = listTaskItems(today, addDays(today, 6));
  return NextResponse.json({ today, timezone: process.env.AIW_TIMEZONE || "Asia/Shanghai", accounts: listAccounts(), subscriptions: listSubscriptions(), tasks });
}
