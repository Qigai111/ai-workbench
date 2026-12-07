import { NextResponse } from "next/server";
import { sessionUser, setUserAvatar } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import {
  AVATAR_MAX_BODY_BYTES,
  AVATAR_SIZE_ERROR,
  AvatarValidationError,
  processAvatarData,
} from "@/lib/avatar-server";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { z } from "zod";

const avatarSchema = z.object({ avatarData: z.string().nullable() });

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });

    const { avatarData } = avatarSchema.parse(await readAuthBody(request, AVATAR_MAX_BODY_BYTES));
    const storedAvatar = await processAvatarData(avatarData);
    setUserAvatar(user.id, storedAvatar);
    return NextResponse.json({ success: true, avatarData: storedAvatar });
  } catch (error) {
    if (error instanceof AvatarValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && error.message === "请求过大") {
      return NextResponse.json({ error: AVATAR_SIZE_ERROR }, { status: 413 });
    }
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    }
    return NextResponse.json({ error: formatClientError(error, "上传头像失败") }, { status: 400 });
  }
});
