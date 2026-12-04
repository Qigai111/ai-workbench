export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_.-]{2,39}$/;

export interface UsernameValidationResult {
  valid: boolean;
  normalized: string;
  error: string;
  suggestion?: string;
}

export function normalizeUsernameInput(raw: string): string {
  return raw.trim().toLowerCase();
}

export function formatRetryWait(seconds: number): string {
  const safe = Math.max(1, Math.ceil(seconds));
  if (safe < 60) return `${safe} 秒`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${mins} 分钟` : `${mins} 分 ${rem} 秒`;
}

export function validateUsernameInput(raw: string): UsernameValidationResult {
  const normalized = normalizeUsernameInput(raw);
  if (!normalized) {
    return { valid: false, normalized, error: "请输入登录名" };
  }

  if (/\s/.test(normalized)) {
    const compact = normalized.replace(/\s+/g, "");
    const underscored = normalized.replace(/\s+/g, "_");
    const candidate = USERNAME_PATTERN.test(compact)
      ? compact
      : USERNAME_PATTERN.test(underscored)
        ? underscored
        : undefined;
    return {
      valid: false,
      normalized,
      suggestion: candidate,
      error: candidate
        ? `登录名不能包含空格（可直接改用「${candidate}」）`
        : "登录名不能包含空格，仅支持英文字母、数字、点(.)、短横线(-)或下划线(_)",
    };
  }

  if (/[^\x00-\x7F]/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "登录名仅支持英文字母和数字，不能包含中文或全角字符（中文昵称可填在下方「团队显示代号」）",
    };
  }

  if (normalized.length < 3 || normalized.length > 40) {
    return {
      valid: false,
      normalized,
      error: `登录名须为 3–40 位（当前 ${normalized.length} 位）`,
    };
  }

  if (!/^[a-z0-9]/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "登录名须以英文字母或数字开头",
    };
  }

  if (!USERNAME_PATTERN.test(normalized)) {
    const badChars = Array.from(new Set(normalized.match(/[^a-z0-9_.-]/g) ?? [])).join(" ");
    return {
      valid: false,
      normalized,
      error: `登录名包含不支持的字符「${badChars}」，仅支持英文字母、数字、点(.)、短横线(-)和下划线(_)`,
    };
  }

  return { valid: true, normalized, error: "" };
}
