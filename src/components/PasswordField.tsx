"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { MAX_PASSWORD_LENGTH } from "@/lib/password-policy";

interface PasswordFieldProps {
  id: string;
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  required?: boolean;
  minLength?: number;
  describedBy?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function PasswordField({ id, name, label, autoComplete, required, minLength, describedBy, value, onChange }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const action = `${visible ? "隐藏" : "显示"}${label}`;
  const Icon = visible ? EyeOff : Eye;

  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="password-input">
      <input 
        id={id} 
        name={name} 
        type={visible ? "text" : "password"} 
        autoComplete={autoComplete} 
        autoCapitalize="none" 
        spellCheck={false}
        required={required} 
        minLength={minLength} 
        maxLength={MAX_PASSWORD_LENGTH} 
        aria-describedby={describedBy}
        value={value}
        onChange={onChange}
      />
      <button type="button" className="icon-button" aria-label={action} title={action} aria-controls={id} onClick={() => setVisible((value) => !value)}>
        <Icon size={16} aria-hidden="true" />
      </button>
    </div>
  </div>;
}
