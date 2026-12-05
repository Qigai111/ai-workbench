/**
 * 表单验证工具函数和类型
 */

export interface ValidationRule {
  required?: boolean | string;
  minLength?: { value: number; message: string };
  maxLength?: { value: number; message: string };
  pattern?: { value: RegExp; message: string };
  validate?: (value: string) => string | true;
}

export interface FieldState {
  value: string;
  error: string;
  touched: boolean;
  dirty: boolean;
}

/**
 * 验证单个字段
 */
export function validateField(value: string, rules: ValidationRule): string {
  // Required
  if (rules.required) {
    const trimmed = value.trim();
    if (!trimmed) {
      return typeof rules.required === "string" ? rules.required : "此字段为必填项";
    }
  }

  // MinLength
  if (rules.minLength && value.length < rules.minLength.value) {
    return rules.minLength.message;
  }

  // MaxLength
  if (rules.maxLength && value.length > rules.maxLength.value) {
    return rules.maxLength.message;
  }

  // Pattern
  if (rules.pattern && !rules.pattern.value.test(value)) {
    return rules.pattern.message;
  }

  // Custom validation
  if (rules.validate) {
    const result = rules.validate(value);
    if (result !== true) {
      return result;
    }
  }

  return "";
}

/**
 * 密码强度计算
 * @returns 0-4 的强度等级
 */
export function calculatePasswordStrength(password: string): {
  score: number;
  label: string;
  feedback: string[];
} {
  if (password.length === 0) {
    return { score: 0, label: "", feedback: [] };
  }

  let score = 0;
  const feedback: string[] = [];

  // 长度检查
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (password.length < 8) feedback.push("至少需要 8 个字符");

  // 包含小写字母
  if (/[a-z]/.test(password)) {
    score++;
  } else {
    feedback.push("建议包含小写字母");
  }

  // 包含大写字母
  if (/[A-Z]/.test(password)) {
    score++;
  } else {
    feedback.push("建议包含大写字母");
  }

  // 包含数字
  if (/\d/.test(password)) {
    score++;
  } else {
    feedback.push("建议包含数字");
  }

  // 包含特殊字符
  if (/[^a-zA-Z0-9]/.test(password)) {
    score++;
  } else {
    feedback.push("建议包含特殊字符");
  }

  // 检查常见弱密码
  const weakPasswords = ["password", "123456", "qwerty", "admin", "letmein"];
  if (weakPasswords.some((weak) => password.toLowerCase().includes(weak))) {
    score = Math.max(0, score - 2);
    feedback.push("避免使用常见密码");
  }

  // 计算最终分数（0-4）
  const finalScore = Math.min(4, Math.floor(score / 1.5));

  const labels = ["", "弱", "一般", "良好", "强"];
  return {
    score: finalScore,
    label: labels[finalScore],
    feedback: feedback.slice(0, 2), // 只显示前两条建议
  };
}

/**
 * 常用验证规则
 */
export const commonRules = {
  username: {
    required: "请输入用户名",
    minLength: { value: 2, message: "用户名至少 2 个字符" },
    maxLength: { value: 40, message: "用户名最多 40 个字符" },
    pattern: {
      value: /^[a-zA-Z0-9_-]+$/,
      message: "用户名只能包含字母、数字、下划线和连字符",
    },
  },
  password: {
    required: "请输入密码",
    minLength: { value: 6, message: "密码至少 6 个字符" },
    maxLength: { value: 256, message: "密码最多 256 个字符" },
  },
  email: {
    required: "请输入邮箱地址",
    pattern: {
      value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      message: "请输入有效的邮箱地址",
    },
  },
  url: {
    pattern: {
      value: /^https?:\/\/.+/,
      message: "请输入有效的 URL（以 http:// 或 https:// 开头）",
    },
  },
  number: {
    pattern: {
      value: /^\d+(\.\d+)?$/,
      message: "请输入有效的数字",
    },
  },
  positiveNumber: {
    pattern: {
      value: /^[1-9]\d*(\.\d+)?$/,
      message: "请输入大于 0 的数字",
    },
  },
};

/**
 * 表单脏值检测
 */
export function isFormDirty(initialValues: Record<string, unknown>, currentValues: Record<string, unknown>): boolean {
  return Object.keys(currentValues).some((key) => {
    const initial = initialValues[key];
    const current = currentValues[key];
    if (initial === current) return false;
    if (initial == null && current === "") return false;
    if (initial === "" && current == null) return false;
    return true;
  });
}
