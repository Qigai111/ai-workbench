"use client";

import { useState, useCallback, useEffect } from "react";
import { validateField, type ValidationRule, type FieldState } from "@/lib/form-validation";

/**
 * 表单字段验证Hook
 */
export function useFormField(initialValue = "", rules?: ValidationRule) {
  const [state, setState] = useState<FieldState>({
    value: initialValue,
    error: "",
    touched: false,
    dirty: false,
  });

  const validate = useCallback(
    (value: string) => {
      if (!rules) return "";
      return validateField(value, rules);
    },
    [rules]
  );

  const setValue = useCallback(
    (value: string) => {
      setState((prev) => ({
        ...prev,
        value,
        dirty: value !== initialValue,
      }));
    },
    [initialValue]
  );

  const setTouched = useCallback(() => {
    setState((prev) => ({ ...prev, touched: true }));
  }, []);

  const handleBlur = useCallback(() => {
    setTouched();
    const error = validate(state.value);
    setState((prev) => ({ ...prev, error }));
  }, [state.value, validate, setTouched]);

  const handleChange = useCallback(
    (value: string) => {
      setValue(value);
      // 如果已经显示过错误，实时更新验证结果
      if (state.touched || state.error) {
        const error = validate(value);
        setState((prev) => ({ ...prev, error }));
      }
    },
    [setValue, validate, state.touched, state.error]
  );

  const reset = useCallback(() => {
    setState({
      value: initialValue,
      error: "",
      touched: false,
      dirty: false,
    });
  }, [initialValue]);

  return {
    ...state,
    setValue,
    setTouched,
    handleBlur,
    handleChange,
    reset,
    isValid: !state.error,
  };
}

/**
 * 表单脏值警告Hook（离开页面时提示未保存）
 */
export function useBeforeUnload(isDirty: boolean, message = "您有未保存的更改，确定要离开吗？") {
  useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = message;
      return message;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, message]);
}

/**
 * 表单提交Hook（处理loading和错误）
 */
export function useFormSubmit<TData = unknown, TResult = void>(
  onSubmit: (data: TData) => Promise<TResult>,
  onSuccess?: (result: TResult) => void
) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = useCallback(
    async (data: TData) => {
      if (pending) return;
      setError("");
      setPending(true);
      try {
        const result = await onSubmit(data);
        onSuccess?.(result);
        return result;
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "操作失败，请重试";
        setError(message);
        throw cause;
      } finally {
        setPending(false);
      }
    },
    [onSubmit, onSuccess, pending]
  );

  const reset = useCallback(() => {
    setError("");
    setPending(false);
  }, []);

  return { handleSubmit, pending, error, reset };
}
