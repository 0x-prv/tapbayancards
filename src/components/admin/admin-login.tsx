"use client";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AdminNotice } from "@/components/admin/admin-feedback";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";
export function AdminLogin() {
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<any | undefined>();
    const [loading, setLoading] = useState(false);
    async function submit(event: any) {
        event.preventDefault();
        setError(undefined);
        setLoading(true);
        try {
            const response = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ identifier, password }) });
            const body = await response.json().catch(() => null);
            if (!response.ok) throw new Error(body?.error ?? "Unable to sign in.");
            window.location.assign(body?.redirectTo ?? "/admin");
        } catch (submissionError) {
            setError(submissionError instanceof Error ? submissionError.message : "Unable to sign in.");
            setLoading(false);
        }
    }
    return <main className="min-h-dvh bg-background text-text-primary">
      <div className="content-shell flex min-h-dvh items-center py-8 sm:py-12">
        <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,440px)] lg:items-center lg:gap-16">
          <section className="max-w-xl">
            <Link href="/" className="inline-flex min-h-11 items-center gap-2.5" aria-label="Tapbayan Cards home">
              <TapbayanLogo className="h-11 w-[58px]" appearance="light" alt="Tapbayan Cards" priority />
              <span className="text-lg font-extrabold">Admin</span>
            </Link>
            <h1 className="page-title mt-10 max-w-[12ch]">Keep every card accounted for.</h1>
            <p className="body-text mt-5 max-w-[54ch] text-text-secondary">
              Manage card records, prepare NFC destinations, and keep ownership changes auditable from one focused workspace.
            </p>
            <div className="mt-8 flex items-start gap-3 border-t border-border pt-5">
              <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-brand" size={18} />
              <p className="text-sm leading-6 text-text-secondary">
                Admin access is limited to provisioned administrator accounts.
              </p>
            </div>
          </section>
          <section className="border border-border bg-surface p-5 shadow-[var(--shadow-md)] sm:p-8">
            <div className="flex items-center gap-3 border-b border-border pb-5">
              <ShieldCheck aria-hidden="true" className="text-brand" size={22} />
              <div>
                <h2 className="section-title">Sign in to admin</h2>
                <p className="mt-1 text-sm text-text-secondary">Use your administrator credentials.</p>
              </div>
            </div>
            <form onSubmit={submit} className="mt-6 space-y-5">
              <div className="form-group">
                <label htmlFor="admin-identifier" className="form-label">Email or username</label>
                <input id="admin-identifier" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" placeholder="admin@tapbayan.cards" className="form-input" />
              </div>
              <div className="form-group">
                <label htmlFor="admin-password" className="form-label">Password</label>
                <div className="flex items-center border border-border-strong bg-surface focus-within:border-focus focus-within:ring-4 focus-within:ring-focus/15">
                  <input id="admin-password" required type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="Enter your password" className="min-h-12 min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none placeholder:text-text-muted" />
                  <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Hide password" : "Show password"} className="btn btn-quiet min-h-11 w-11 shrink-0 p-0">
                    {showPassword ? <EyeOff aria-hidden="true" size={17} /> : <Eye aria-hidden="true" size={17} />}
                  </button>
                </div>
              </div>
              {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}
              <button type="submit" disabled={loading} className="btn btn-primary btn-full min-h-12">
                {loading ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <ArrowRight aria-hidden="true" size={16} />}
                {loading ? "Checking…" : "Continue"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>;
}
