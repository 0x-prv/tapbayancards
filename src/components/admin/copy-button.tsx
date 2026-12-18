"use client";
import { AlertCircle, Check, Clipboard } from "lucide-react";
import { useState } from "react";
import { copyText } from "@/components/admin/clipboard";
export function CopyButton({ value, label = "Copy", successLabel = "Copied", className = "" }: any) {
    const [state, setState] = useState("idle");
    const [error, setError] = useState("");
    async function handleCopy() {
        const copyValue = value.startsWith("/") && "undefined" !== "undefined" ? new URL(value, window.location.origin).toString() : value;
        const result = await copyText(copyValue);
        if (result.success) {
            setState("success");
            setError("");
            window.setTimeout(() => setState("idle"), 1800);
        } else {
            setState("error");
            setError(result.message);
        }
    }
    return <span className={`inline-flex min-w-0 flex-col items-stretch ${className}`.trim()}>
      <button type="button" onClick={handleCopy} className="btn btn-outline min-h-11 px-3 text-xs" aria-label={label}>
        <span aria-hidden="true">
          {state === "success" ? <Check key="success" className="icon-swap" size={14} /> : state === "error" ? <AlertCircle key="error" className="icon-swap" size={14} /> : <Clipboard key="idle" size={14} />}
        </span>
        {state === "success" ? successLabel : state === "error" ? "Try again" : label}
      </button>
      {state === "error" ? <span role="alert" className="mt-2 max-w-56 text-xs leading-5 text-danger">{error}</span> : null}
    </span>;
}
