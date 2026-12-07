"use client";

import { useState } from "react";

export function GoogleLinkButton({ label, className }: { label: string; className: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function startLinking() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/google/start?purpose=link", { method: "POST", credentials: "same-origin", headers: { accept: "application/json" }, });
      const body = await response.json().catch(() => null) as { success?: boolean; authorizationUrl?: string; error?: string } | null;
      if (!response.ok || !body?.success || !body.authorizationUrl) throw new Error(body?.error || "Google sign-in could not be started.");
      const authorizationUrl = new URL(body.authorizationUrl);
      if (authorizationUrl.origin !== "https://accounts.google.com") throw new Error("Google sign-in could not be started.");
      window.location.assign(authorizationUrl.toString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Google sign-in could not be started.");
      setBusy(false);
    }
  }

  return <span className="inline-flex flex-col items-start gap-1"><button type="button" className={className} onClick={() => void startLinking()} disabled={busy}>{busy ? "Connecting…" : label}</button>{error ? <span role="alert" className="text-sm text-danger">{error}</span> : null}</span>;
}
