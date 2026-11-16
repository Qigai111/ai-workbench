import { z } from "zod";

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "日期无效");

export function isCalendarDate(value: string): boolean {
  return calendarDate.safeParse(value).success;
}

const clockTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);

export const accountSchema = z.object({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(["relay", "official"]),
  adapter: z.enum(["newapi", "oneapi", "manual"]),
  baseUrl: z.string().trim().max(500).nullable().optional(),
  currency: z.string().trim().min(1).max(8).default("USD"),
  siteTimezone: z.string().trim().min(1).max(80).default("Asia/Shanghai"),
  credential: z.string().trim().max(2000).optional(),
  credentialKind: z.enum(["account_token", "model_key"]).default("account_token"),
});

export const subscriptionSchema = z.object({
  accountId: z.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1).max(100),
  priceMinor: z.number().int().nonnegative().default(0),
  currency: z.string().trim().min(1).max(8).default("USD"),
  billingCycle: z.enum(["monthly", "yearly", "custom"]).default("monthly"),
  renewDate: calendarDate.nullable().optional(),
  autoRenew: z.boolean().default(true),
  manualUsed: z.string().max(200).default(""),
  notes: z.string().max(2000).default(""),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.enum(["deadline", "weekly"]),
  dueDate: calendarDate.nullable().optional(),
  dueTime: clockTime.nullable().optional(),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
  priority: z.number().int().min(1).max(3).default(2),
  notes: z.string().max(2000).default(""),
});

export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("站点地址无效"); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("站点地址只能使用 http 或 https");
  if (url.username || url.password || url.search || url.hash) throw new Error("站点地址不能包含账号、密码、查询参数或片段");
  return url.toString().replace(/\/$/, "");
}

export function assertSameOrigin(request: Request): void {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  if (!origin) throw new Error("缺少请求来源信息");
  const host = request.headers.get("host");
  const originUrl = new URL(origin);
  if (!host || originUrl.host !== host) throw new Error("请求来源校验失败");
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const requestProtocol = forwardedProtocol ? `${forwardedProtocol}:` : new URL(request.url).protocol;
  if (originUrl.protocol !== requestProtocol) throw new Error("请求来源协议校验失败");
}
