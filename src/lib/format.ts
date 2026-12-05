/**
 * 数据格式化工具函数
 */

/**
 * 格式化相对时间
 * @example formatRelativeTime(new Date(Date.now() - 60000)) // "1分钟前"
 */
export function formatRelativeTime(date: Date | string): string {
  const now = Date.now();
  const then = typeof date === "string" ? Date.parse(date) : date.getTime();
  const diff = now - then;

  if (diff < 0) return "刚刚"; // 未来时间
  if (diff < 60_000) return "刚刚"; // 1分钟内
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}分钟前`; // 1小时内
  if (diff < 86_400_000) {
    // 今天
    const hours = Math.floor(diff / 3_600_000);
    return `${hours}小时前`;
  }

  const dateObj = typeof date === "string" ? new Date(date) : date;
  const nowDate = new Date();

  // 昨天
  const yesterday = new Date(nowDate);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateObj.toDateString() === yesterday.toDateString()) {
    return `昨天 ${dateObj.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`;
  }

  // 本年
  if (dateObj.getFullYear() === nowDate.getFullYear()) {
    return dateObj.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
  }

  // 往年
  return dateObj.toLocaleDateString("zh-CN", { year: "numeric", month: "numeric", day: "numeric" });
}

/**
 * 格式化大数字（带千分位或K/M后缀）
 * @param num 数字
 * @param compact 是否使用紧凑格式（1.2K, 1.2M）
 */
export function formatNumber(num: number, compact = false): string {
  if (!compact) {
    return num.toLocaleString("zh-CN");
  }

  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1)}M`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1)}K`;
  }
  return num.toLocaleString("zh-CN");
}

/**
 * 格式化百分比
 * @param value 0-100的数值
 * @param decimals 小数位数
 */
export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value == null) return "未知";
  return `${value.toFixed(decimals)}%`;
}

/**
 * 格式化文件大小
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

/**
 * 格式化持续时间
 * @example formatDuration(90) // "1分30秒"
 */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}秒`;
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (minutes < 60) {
    return secs > 0 ? `${minutes}分${secs}秒` : `${minutes}分钟`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}小时${mins}分钟` : `${hours}小时`;
  }
  const days = Math.floor(hours / 24);
  const hrs = hours % 24;
  return hrs > 0 ? `${days}天${hrs}小时` : `${days}天`;
}

/**
 * 安全地截断文本
 */
export function truncate(text: string, maxLength: number, ellipsis = "…"): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - ellipsis.length) + ellipsis;
}

/**
 * 格式化货币（统一格式）
 */
export function formatCurrency(amount: number, currency: "CNY" | "USD" = "CNY", decimals = 2): string {
  const symbol = currency === "CNY" ? "¥" : "$";
  return `${symbol} ${amount.toFixed(decimals)}`;
}
