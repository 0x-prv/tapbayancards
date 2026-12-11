"use client";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { canSubmitRecovery , type RecoveryStatus} from "@/components/owner/recovery-flow";
export function RecoveryForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const token = searchParams.get("token");
    const googleFailure = searchParams.get("google");
    // A failed Google callback also carries method=google; its message belongs
    // on the recovery landing, not on the card picker.
    const googleMode = searchParams.get("method") === "google" && !googleFailure;
    const [status, setStatus] = useState<RecoveryStatus>("idle");
    const [message, setMessage] = useState("");
    const [googleCards, setGoogleCards] = useState<Array<{ index: number; label: string }>>([]);
    const submissionLock = useRef(false);
    async function loadGoogleCards() {
        setMessage("");
        try {
            const response = await fetch("/api/auth/google/recovery", { credentials: "same-origin", cache: "no-store" });
            const body = await response.json();
            if (!response.ok || !body.success) throw new Error(body.error || "Google recovery session expired.");
            const cards = body.cards ?? [];
            if (!cards.length) throw new Error("No active card is linked to this Google account.");
            setGoogleCards(cards);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Google recovery session expired.");
        }
    }
    async function restoreGoogleAccess(index: number) {
        if (submissionLock.current) return;
        submissionLock.current = true;
        setStatus("submitting");
        setMessage("");
        try {
            const response = await fetch("/api/auth/google/recovery", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ index }) });
            const body = await response.json();
            if (!response.ok || !body.success || !body.slug) throw new Error(body.error || "Google recovery could not be completed.");
            router.replace(`/card/${encodeURIComponent(body.slug)}`);
        } catch (error) {
            submissionLock.current = false;
            setStatus("error");
            setMessage(error instanceof Error ? error.message : "Google recovery could not be completed.");
        }
    }
    if (googleMode) return <main className="min-h-dvh bg-background text-text-primary">
      <div className="content-shell flex min-h-dvh items-center py-10 sm:py-12">
        <section aria-labelledby="recovery-heading" className="mx-auto w-full max-w-md border border-border bg-surface p-6 text-center shadow-[var(--shadow-sm)] sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center border border-brand/25 bg-brand-soft text-brand">
            <ShieldCheck aria-hidden="true" size={21} />
          </div>
          <h1 id="recovery-heading" className="page-title mt-5">Choose a card to recover</h1>
          <p className="body-text mt-3 text-center text-text-secondary">
            Select one of the cards linked to your verified Google account.
          </p>
          {message ? <p role="alert" className="mt-4 text-sm text-danger">{message}</p> : null}
          <div className="mt-6 grid gap-3">
            {googleCards.map((card) => <button type="button" onClick={() => void restoreGoogleAccess(card.index)} disabled={status === "submitting"} className="btn btn-primary btn-full min-h-12" key={card.index}>
              {status === "submitting" ? "Restoring access…" : `Recover ${card.label}`}
            </button>)}
          </div>
          {!googleCards.length && !message ? <button type="button" onClick={() => void loadGoogleCards()} className="btn btn-primary btn-full mt-4 min-h-12">
            Show my linked cards
          </button> : null}
          {!googleCards.length && message ? <a href="/api/auth/google/start?purpose=recover" className="btn btn-secondary btn-full mt-4 min-h-12">
            Continue with Google again
          </a> : null}
          <Link href="/recover" className="btn btn-quiet btn-full mt-4 min-h-11">
            Other recovery options
          </Link>
        </section>
      </div>
    </main>;
    async function restoreAccess() {
        if (!canSubmitRecovery(token, status, submissionLock.current)) return;
        submissionLock.current = true;
        setStatus("submitting");
        setMessage("");
        try {
            const response = await fetch("/api/owner/recover", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success || !body.slug) throw new Error(body?.error || "This recovery link is invalid or expired.");
            setStatus("success");
            setMessage("Ownership claimed. Opening your public card…");
            router.replace(`/card/${encodeURIComponent(body.slug)}`);
        } catch (error) {
            submissionLock.current = false;
            setStatus("error");
            setMessage(error instanceof Error ? error.message : "This recovery link is invalid or expired.");
        }
    }
    if (!token) {
        const failureMessage = googleFailure === "failed" ? "Google recovery could not be completed. Check that you chose the Google account linked to your card, then try again." : googleFailure === "cancelled" ? "Google recovery was cancelled. You can try again when you are ready." : googleFailure === "unavailable" ? "Google recovery is temporarily unavailable. Try again later." : googleFailure === "rate-limited" ? "Too many recovery attempts from this network. Wait a few minutes, then try again." : googleFailure === "already-linked" ? "That card is linked to a different Google account. Use the Google account you linked before." : "";
        return <main className="min-h-dvh bg-background text-text-primary">
      <div className="content-shell flex min-h-dvh items-center py-10 sm:py-12">
        <section aria-labelledby="recovery-heading" className="mx-auto w-full max-w-md border border-border bg-surface p-6 text-center shadow-[var(--shadow-sm)] sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center border border-brand/25 bg-brand-soft text-brand">
            <ShieldCheck aria-hidden="true" size={21} />
          </div>
          <h1 id="recovery-heading" className="page-title mt-5 text-center">Recover card access</h1>
          <p className="body-text mt-3 text-center text-text-secondary">
            Continue with the Google account you linked to your card. If you never linked Google, ask Tapbayan for a private one-time recovery link.
          </p>
          {failureMessage ? <p role="alert" className="mt-4 text-sm text-danger">{failureMessage}</p> : null}
          <a href="/api/auth/google/start?purpose=recover" className="btn btn-primary btn-full mt-6 min-h-12">
            Continue with Google
          </a>
          <Link href="/" className="btn btn-quiet btn-full mt-4 min-h-11">Back to home</Link>
        </section>
      </div>
    </main>;
    }
    const effectiveStatus = status;
    const effectiveMessage = message || "This secure, one-time link lets you claim ownership of your existing card. Continue only if you requested it.";
    return <main className="min-h-dvh bg-background text-text-primary">
      <div className="content-shell flex min-h-dvh items-center py-10 sm:py-12">
        <section aria-labelledby="recovery-heading" className="mx-auto w-full max-w-md border border-border bg-surface p-6 text-center shadow-[var(--shadow-sm)] sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center border border-brand/25 bg-brand-soft text-brand">
            {effectiveStatus === "submitting" ? <LoaderCircle aria-hidden="true" className="animate-spin" size={20} /> : <ShieldCheck aria-hidden="true" size={21} />}
          </div>
          <h1 id="recovery-heading" className="page-title mt-5 text-center">
            {effectiveStatus === "idle" ? "Claim card ownership" : effectiveStatus === "submitting" ? "Claiming ownership…" : effectiveStatus === "success" ? "Ownership claimed" : "Recovery link unavailable"}
          </h1>
          <p role={effectiveStatus === "error" ? "alert" : "status"} aria-live="polite" className="body-text mt-3 text-center">
            {effectiveMessage}
          </p>
          {effectiveStatus === "idle" ? <button type="button" onClick={() => void restoreAccess()} disabled={!canSubmitRecovery(token, status, false)} className="btn btn-primary btn-full mt-6" aria-busy={false}>
            <ShieldCheck aria-hidden="true" size={17} />
            Claim Ownership
          </button> : null}
          {effectiveStatus === "submitting" ? <button type="button" disabled className="btn btn-primary btn-full mt-6" aria-busy="true">
            <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
            Claiming ownership…
          </button> : null}
          {effectiveStatus === "error" ? <Link href="/" className="btn btn-primary btn-full mt-6">Back to home</Link> : null}
        </section>
      </div>
    </main>;
}
