import { NextResponse } from "next/server";
import { sessionUser, setUserAvatar } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { z } from "zod";

const avatarSchema = z.object({
  avatarData: z.string().max(300000), // ~200KB base64 encoded
});

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });

    const body = avatarSchema.parse(await readAuthBody(request, 400_000));
    const { avatarData } = body;

    // 验证是否是有效的 base64 数据
    if (!/^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(avatarData)) {
      return NextResponse.json({ error: "头像格式无效，仅支持图片格式" }, { status: 400 });
    }

    // 检查大小（base64 编码后的大小）
    const sizeInBytes = (avatarData.length * 3) / 4;
    if (sizeInBytes > 200_000) {
      return NextResponse.json({ error: "头像大小不能超过 200KB" }, { status: 400 });
    }

    setUserAvatar(user.id, avatarData);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    }
    return NextResponse.json({ error: formatClientError(error, "上传头像失败") }, { status: 400 });
  }
});
