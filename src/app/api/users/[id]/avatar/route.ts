import { NextResponse } from "next/server";
import { getUserProfile } from "@/db/identity";
import { withWorkspace } from "@/lib/auth";

export const GET = withWorkspace(async (request, { params }: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await params;
    const userId = parseInt(id, 10);
    
    if (!Number.isInteger(userId) || userId < 1) {
      return NextResponse.json({ error: "用户 ID 无效" }, { status: 400 });
    }

    const profile = getUserProfile(userId);
    
    if (profile.avatarData) {
      return NextResponse.json({
        avatarData: profile.avatarData,
        isDefault: false,
      });
    }

    // 返回默认头像 ID（基于用户 ID 取模）
    const defaultAvatarId = ((userId - 1) % 5) + 1;
    return NextResponse.json({
      avatarData: `default-${defaultAvatarId}`,
      isDefault: true,
    });
  } catch (error) {
    return NextResponse.json({ error: "获取头像失败" }, { status: 500 });
  }
});
