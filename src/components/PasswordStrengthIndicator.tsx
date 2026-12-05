"use client";

import { useMemo } from "react";
import { calculatePasswordStrength } from "@/lib/form-validation";

export interface PasswordStrengthIndicatorProps {
  password: string;
  showFeedback?: boolean;
}

export function PasswordStrengthIndicator({ password, showFeedback = true }: PasswordStrengthIndicatorProps) {
  const strength = useMemo(() => calculatePasswordStrength(password), [password]);

  if (!password || strength.score === 0) return null;

  const colors = ["", "#a93638", "#8a5414", "#16685d", "#246c41"];

  return (
    <div className="password-strength" role="status" aria-live="polite">
      <div className="password-strength-bar">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`password-strength-segment ${i <= strength.score ? "active" : ""}`}
            style={{
              backgroundColor: i <= strength.score ? colors[strength.score] : undefined,
            }}
          />
        ))}
      </div>
      {strength.label && (
        <div className="password-strength-label">
          <span
            className={`password-strength-badge strength-${strength.score}`}
            style={{ color: colors[strength.score] }}
          >
            密码强度：{strength.label}
          </span>
        </div>
      )}
      {showFeedback && strength.feedback.length > 0 && (
        <ul className="password-strength-feedback">
          {strength.feedback.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
