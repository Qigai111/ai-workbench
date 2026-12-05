import { NextResponse } from "next/server";
import { sessionUser, getTodayChampion, updateChampionQuote, setUserQuote } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { todayInTimezone } from "@/lib/time";
import { z } from "zod";

const quoteSchema = z.object({
  quote: z.string().min(1).max(50),
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });

    const body = quoteSchema.parse(await readAuthBody(request, 1024));
    const { quote } = body;

    // 检查字符长度（不是字节长度）
    if (quote.length > 50) {
      return NextResponse.json({ error: "名言不能超过 50 字", success: false }, { status: 400 });
    }

    const timezone = process.env.AIW_TIMEZONE || "Asia/Shanghai";
    const today = todayInTimezone(timezone);

    // 检查是否是今日冠军
    const todayChampion = getTodayChampion(today);
    if (!todayChampion || todayChampion.userId !== user.id) {
      return NextResponse.json({ error: "你不是今日冠军，无法提交名言", success: false }, { status: 403 });
    }

    // 检查是否已经提交过名言
    if (todayChampion.quote !== null) {
      return NextResponse.json({ error: "你已经提交过名言，不能重复提交", success: false }, { status: 400 });
    }

    // 更新冠军名言
    const updated = updateChampionQuote(user.id, today, quote);
    if (!updated) {
      return NextResponse.json({ error: "更新名言失败", success: false }, { status: 500 });
    }

    // 同时更新用户的 current_quote
    setUserQuote(user.id, quote);

    return NextResponse.json({ success: true, message: "名言提交成功" });
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效", success: false }, { status: 403 });
    }
    return NextResponse.json({ error: formatClientError(error, "提交名言失败"), success: false }, { status: 400 });
  }
});
