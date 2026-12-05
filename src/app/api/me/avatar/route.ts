import { NextResponse } from "next/server";
import sharp from "sharp";
import { sessionUser, setUserAvatar } from "@/db/identity";
import { requestToken, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { assertSameOrigin, formatClientError, SameOriginError } from "@/lib/validation";
import { AVATAR_MAX_BYTES, AVATAR_MAX_MB } from "@/lib/avatar";
import { z } from "zod";

const avatarSchema = z.object({ avatarData: z.string().nullable() });
// The browser sends base64 in JSON, so the request is larger than the original file.
const maxBodyBytes = 4 * Math.ceil(AVATAR_MAX_BYTES / 3) + 4096;
const maxUncompressedAvatarBytes = 200_000;
const sizeError = `头像大小不能超过 ${AVATAR_MAX_MB} MB`;
const formatError = "请选择有效的 PNG、JPEG、GIF 或 WebP 图片";

function oversizedAvatar() {
  return NextResponse.json({ error: sizeError }, { status: 413 });
}

function matchesImageFormat(type: string, bytes: Buffer) {
  if (type === "png") return bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  if (type === "gif") return /^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6));
  if (type === "webp") return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
}

export const POST = withWorkspace(async (request) => {
  try {
    assertSameOrigin(request);
    const user = sessionUser(requestToken(request));
    if (!user) return NextResponse.json({ error: "请先登录" }, { status: 401 });

    const { avatarData } = avatarSchema.parse(await readAuthBody(request, maxBodyBytes));
    let storedAvatar = avatarData;
    if (avatarData !== null) {
      const image = /^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(avatarData);
      const bytes = image ? Buffer.from(image[2], "base64") : null;
      if (!image || !bytes || bytes.toString("base64") !== image[2] || !matchesImageFormat(image[1], bytes)) {
        return NextResponse.json({ error: formatError }, { status: 400 });
      }
      if (bytes.length > AVATAR_MAX_BYTES) {
        return oversizedAvatar();
      }
      if (bytes.length > maxUncompressedAvatarBytes) {
        try {
          const thumbnail = await sharp(bytes, { animated: true, limitInputPixels: 100_000_000 })
            .autoOrient()
            .resize(256, 256, { fit: "inside", withoutEnlargement: true })
            .webp({ quality: 82 })
            .toBuffer();
          storedAvatar = `data:image/webp;base64,${thumbnail.toString("base64")}`;
        } catch {
          return NextResponse.json({ error: "无法处理这张头像，请检查图片格式和尺寸" }, { status: 400 });
        }
      }
    }

    setUserAvatar(user.id, storedAvatar);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "请求过大") return oversizedAvatar();
    if (error instanceof SameOriginError) {
      return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
    }
    return NextResponse.json({ error: formatClientError(error, "上传头像失败") }, { status: 400 });
  }
});
