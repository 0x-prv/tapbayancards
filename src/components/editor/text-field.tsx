"use client";

import type { ChangeEvent } from "react";

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  autoComplete?: string;
  inputMode?: "email" | "tel";
  type?: "text" | "email" | "tel";
  required?: boolean;
  list?: string;
  maxLength?: number;
  error?: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

export function TextField({ id, label, value, placeholder, autoComplete, inputMode, type = "text", required = false, list, maxLength, error, onChange }: TextFieldProps) {
  return (
    <div className="form-group">
      <label htmlFor={id} className="form-label">{label}{required ? <span className="ml-2 text-xs font-normal text-text-muted">Required</span> : null}</label>
      <input id={id} type={type} value={value} onChange={onChange} placeholder={placeholder} autoComplete={autoComplete} inputMode={inputMode} autoCapitalize={type === "text" ? undefined : "none"} autoCorrect={type === "text" ? undefined : "off"} spellCheck={type === "text" ? undefined : false} list={list} maxLength={maxLength} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className="form-input text-[16px]" />
      {error ? <p id={`${id}-error`} className="text-sm font-semibold text-danger">{error}</p> : null}
    </div>
  );
}
