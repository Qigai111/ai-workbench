/**
 * 错误处理工具函数
 */

export type ErrorType = "network" | "auth" | "permission" | "validation" | "server" | "unknown";

export interface ErrorInfo {
  type: ErrorType;
  message: string;
  retryable: boolean;
  action?: "relogin" | "retry" | "contact" | "none";
  details?: string;
}

/**
 * 解析错误并返回结构化信息
 */
export function parseError(error: unknown): ErrorInfo {
  // 网络错误
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    
    if (message.includes("failed to fetch") || message.includes("network") || message.includes("timeout")) {
      return {
        type: "network",
        message: "网络连接失败，请检查网络后重试",
        retryable: true,
        action: "retry",
      };
    }

    if (message.includes("401") || message.includes("unauthorized")) {
      return {
        type: "auth",
        message: "登录已过期，请重新登录",
        retryable: false,
        action: "relogin",
      };
    }

    if (message.includes("403") || message.includes("forbidden")) {
      return {
        type: "permission",
        message: "没有权限执行此操作",
        retryable: false,
        action: "none",
      };
    }

    if (message.includes("400") || message.includes("validation")) {
      return {
        type: "validation",
        message: error.message,
        retryable: false,
        action: "none",
      };
    }

    if (message.includes("500") || message.includes("502") || message.includes("503") || message.includes("504")) {
      return {
        type: "server",
        message: "服务器错误，请稍后重试",
        retryable: true,
        action: "retry",
        details: "如果问题持续，请联系管理员",
      };
    }

    return {
      type: "unknown",
      message: error.message,
      retryable: false,
      action: "none",
    };
  }

  if (typeof error === "string") {
    return {
      type: "unknown",
      message: error,
      retryable: false,
      action: "none",
    };
  }

  return {
    type: "unknown",
    message: "发生未知错误",
    retryable: false,
    action: "none",
  };
}

/**
 * 获取用户友好的错误消息
 */
export function getErrorMessage(error: unknown): string {
  const info = parseError(error);
  return info.message;
}

/**
 * 判断错误是否可重试
 */
export function isRetryable(error: unknown): boolean {
  const info = parseError(error);
  return info.retryable;
}

/**
 * 获取错误的建议操作
 */
export function getErrorAction(error: unknown): ErrorInfo["action"] {
  const info = parseError(error);
  return info.action;
}
