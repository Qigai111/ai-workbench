export function nowIso(): string {
  return new Date().toISOString();
}

export function todayInTimezone(timezone = process.env.AIW_TIMEZONE || "Asia/Shanghai"): string {
  return dateInTimezone(new Date(), timezone);
}

export function dateInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function localDayStartUnix(date: string, timezone = process.env.AIW_TIMEZONE || "Asia/Shanghai"): number {
  const [year, month, day] = date.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day);
  const offsetAt = (timestamp: number) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(timestamp));
    const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value || 0);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - timestamp;
  };
  let result = target - offsetAt(target);
  result = target - offsetAt(result);
  return Math.floor(result / 1000);
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat("zh-CN", { ...options, timeZone: process.env.AIW_TIMEZONE || "Asia/Shanghai" }).format(new Date(`${date}T12:00:00Z`));
}

export function formatResetCountdown(resetAt: string | null, now: number): string {
  const remainingMs = resetAt ? Date.parse(resetAt) - now : NaN;
  if (!Number.isFinite(remainingMs)) return "重置时间未知";
  if (remainingMs <= 0) return "已到重置时间";
  const minutes = Math.floor(remainingMs / 60_000);
  if (minutes === 0) return "不到 1 分钟后重置";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `${days} 天 ${hours} 小时后重置`;
  if (hours > 0) return `${hours} 小时 ${minutes % 60} 分钟后重置`;
  return `${minutes} 分钟后重置`;
}
