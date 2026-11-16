import { NextResponse } from "next/server";
import { getAccount, recentUsageDays } from "@/db/repositories";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const accountId = Number((await params).id);
  if (!getAccount(accountId)) return NextResponse.json({ error: "账户不存在" }, { status: 404 });
  return NextResponse.json({ usage: recentUsageDays(accountId, 7).reverse() });
}
