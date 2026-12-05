"use client";

import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { CheckCircle, XCircle, AlertCircle, Info, X } from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";
export type ToastPosition = "top-right" | "top-center" | "bottom-right" | "bottom-center";

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

interface ToastContextValue {
  showToast: (toast: Omit<Toast, "id">) => void;
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return context;
}

interface ToastItemProps {
  toast: Toast;
  onDismiss: (id: string) => void;
}

function ToastItem({ toast, onDismiss }: ToastItemProps) {
  const duration = toast.duration ?? 5000;
  const [progress, setProgress] = useState(100);
  const [isExiting, setIsExiting] = useState(false);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const icons = {
    success: <CheckCircle size={18} />,
    error: <XCircle size={18} />,
    warning: <AlertCircle size={18} />,
    info: <Info size={18} />,
  };

  const handleDismiss = useCallback(() => {
    if (dismissTimer.current !== null) return;
    setIsExiting(true);
    dismissTimer.current = setTimeout(() => onDismiss(toast.id), 200);
  }, [toast.id, onDismiss]);

  // 自动消失和进度条
  useEffect(() => {
    const start = performance.now();
    const interval = setInterval(() => {
      setProgress(Math.max(0, 100 * (1 - (performance.now() - start) / duration)));
    }, 50);
    const timeout = setTimeout(handleDismiss, duration);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
      if (dismissTimer.current !== null) {
        clearTimeout(dismissTimer.current);
        dismissTimer.current = null;
      }
    };
  }, [duration, handleDismiss]);

  return (
    <div
      className={`toast-item toast-${toast.type} ${isExiting ? "toast-exit" : ""}`}
      role="alert"
      aria-live="polite"
    >
      <div className="toast-content">
        <span className="toast-icon" aria-hidden="true">
          {icons[toast.type]}
        </span>
        <span className="toast-message">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            className="toast-action"
            onClick={() => {
              toast.action!.onClick();
              handleDismiss();
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button
          type="button"
          className="toast-close"
          onClick={handleDismiss}
          aria-label="关闭"
        >
          <X size={16} />
        </button>
      </div>
      <div className="toast-progress">
        <div
          className="toast-progress-bar"
          style={{ width: `${progress}%` }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

interface ToastProviderProps {
  children: ReactNode;
  position?: ToastPosition;
  maxToasts?: number;
}

export function ToastProvider({ children, position = "top-right", maxToasts = 5 }: ToastProviderProps) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback(
    (toast: Omit<Toast, "id">) => {
      const id = `toast-${Date.now()}-${Math.random()}`;
      setToasts((prev) => {
        const updated = [{ ...toast, id }, ...prev];
        return updated.slice(0, maxToasts);
      });
    },
    [maxToasts]
  );

  const success = useCallback((message: string, duration?: number) => {
    showToast({ type: "success", message, duration });
  }, [showToast]);

  const error = useCallback((message: string, duration?: number) => {
    showToast({ type: "error", message, duration });
  }, [showToast]);

  const warning = useCallback((message: string, duration?: number) => {
    showToast({ type: "warning", message, duration });
  }, [showToast]);

  const info = useCallback((message: string, duration?: number) => {
    showToast({ type: "info", message, duration });
  }, [showToast]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, success, error, warning, info, dismiss }}>
      {children}
      {toasts.length > 0 && (
        <div className={`toast-container toast-${position}`} aria-live="polite" aria-atomic="false">
          {toasts.map((toast) => (
            <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}
