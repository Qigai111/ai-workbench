import sharp from "sharp";
import { AVATAR_MAX_BYTES, AVATAR_MAX_MB } from "@/lib/avatar";

// 浏览器通过 JSON 传输 base64，体积约为原始文件的 4/3。
export const AVATAR_MAX_BODY_BYTES = 4 * Math.ceil(AVATAR_MAX_BYTES / 3) + 4096;
const MAX_UNCOMPRESSED_AVATAR_BYTES = 200_000;

export const AVATAR_SIZE_ERROR = `头像大小不能超过 ${AVATAR_MAX_MB} MB`;
export const AVATAR_FORMAT_ERROR = "请选择有效的 PNG、JPEG、GIF 或 WebP 图片";

export class AvatarValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "AvatarValidationError";
    this.status = status;
  }
}

function matchesImageFormat(type: string, bytes: Buffer): boolean {
  if (type === "png") return bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  if (type === "gif") return /^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6));
  if (type === "webp") return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
}

/**
 * 校验并按需压缩头像为 256×256 WebP Data URL（支持传 null 清空头像）。
 */
export async function processAvatarData(avatarData: string | null): Promise<string | null> {
  if (avatarData === null) return null;
  const image = /^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(avatarData);
  const bytes = image ? Buffer.from(image[2], "base64") : null;
  if (!image || !bytes || bytes.toString("base64") !== image[2] || !matchesImageFormat(image[1], bytes)) {
    throw new AvatarValidationError(AVATAR_FORMAT_ERROR, 400);
  }
  if (bytes.length > AVATAR_MAX_BYTES) {
    throw new AvatarValidationError(AVATAR_SIZE_ERROR, 413);
  }
  if (bytes.length <= MAX_UNCOMPRESSED_AVATAR_BYTES) {
    return avatarData;
  }
  try {
    const thumbnail = await sharp(bytes, { animated: true, limitInputPixels: 100_000_000 })
      .autoOrient()
      .resize(256, 256, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return `data:image/webp;base64,${thumbnail.toString("base64")}`;
  } catch {
    throw new AvatarValidationError("无法处理这张头像，请检查图片格式和尺寸", 400);
  }
}
