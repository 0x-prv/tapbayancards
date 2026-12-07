"use client";
import { Check, LoaderCircle, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { contactSubmissionSchema } from "@/lib/validation/contact-exchange";
export function ContactExchangeButton({ slug, cardOwnerName }: any) {
    const dialogRef = useRef<any>(null);
    const formRef = useRef<any>(null);
    const submittingRef = useRef(false);
    const [submissionKey, setSubmissionKey] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [sent, setSent] = useState(false);
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (!dialog.open) return;
        dialog.querySelector("input[name='fullName']")?.focus();
    }, [
        submissionKey
    ]);
    function openSheet() {
        formRef.current?.reset();
        setSubmissionKey(window.crypto.randomUUID());
        setError("");
        setSent(false);
        requestAnimationFrame(() => dialogRef.current?.showModal());
    }
    function closeSheet() {
        if (submittingRef.current) return;
        dialogRef.current?.close();
        setError("");
        setSent(false);
    }
    async function submit(event: any) {
        event.preventDefault();
        if (submittingRef.current || sent) return;
        const form = new FormData(event.currentTarget);
        const value = { fullName: String(form.get("fullName") ?? ""), email: String(form.get("email") ?? ""), phone: String(form.get("phone") ?? ""), company: String(form.get("company") ?? ""), message: String(form.get("message") ?? ""), consent: form.get("consent") === "on", submissionKey, website: String(form.get("website") ?? "") };
        const parsed = contactSubmissionSchema.safeParse(value);
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? "Check your details and try again.");
            const field = parsed.error.issues[0]?.path[0];
            if (field === "fullName" || field === "email" || field === "phone") event.currentTarget.querySelector(`[name="${field}"]`)?.focus();
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        setError("");
        try {
            const response = await fetch(`/api/contact-exchange/${encodeURIComponent(slug)}`, { method: "POST", credentials: "omit", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data) });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.success) throw new Error(result?.error || "Your contact could not be sent. Please try again.");
            setSent(true);
        } catch (submitError) {
            setError(submitError instanceof Error ? submitError.message : "Your contact could not be sent. Please try again.");
        } finally{
            submittingRef.current = false;
            setSubmitting(false);
        }
    }
    return <>
      <button type="button" onClick={openSheet} className="profile-primary-action profile-exchange-trigger">
        <Send aria-hidden="true" size={17} />
        <span>Exchange Contact</span>
      </button>
      <dialog ref={dialogRef} className="contact-exchange-dialog" aria-labelledby="contact-exchange-title" onCancel={(event) => { if (submittingRef.current) event.preventDefault(); }} onClick={(event) => { if (event.target === event.currentTarget && !submittingRef.current) dialogRef.current?.close(); }}>
        <div className="contact-exchange-sheet">
          <div className="contact-exchange-heading">
            <div>
              <h2 id="contact-exchange-title">Exchange contact details</h2>
              <p>
                Send your details to {cardOwnerName}
                .
              </p>
            </div>
            <button type="button" onClick={closeSheet} aria-label="Close contact form" disabled={submitting} className="contact-exchange-close">
              <X aria-hidden="true" size={19} />
            </button>
          </div>
          {sent ? <div className="contact-exchange-result" role="status">
            <span className="contact-exchange-success-icon"><Check aria-hidden="true" size={19} /></span>
            <h3>Contact sent</h3>
            <p>
              {cardOwnerName}
              {" received your details and can follow up directly."}
            </p>
            <button type="button" onClick={closeSheet} className="btn btn-primary min-h-11">Done</button>
          </div> : <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="contact-exchange-form">
            <label className="contact-exchange-field">
              <span>Full name 
                <b aria-hidden="true">*</b>
              </span>
              <input name="fullName" autoComplete="name" maxLength={120} required className="form-input" />
            </label>
            <div className="contact-exchange-methods">
              <label className="contact-exchange-field">
                <span>Email address</span>
                <input name="email" type="email" inputMode="email" autoComplete="email" maxLength={254} className="form-input" />
              </label>
              <label className="contact-exchange-field">
                <span>Phone number</span>
                <input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} className="form-input" />
              </label>
            </div>
            <p className="contact-exchange-hint">
              Provide an email address or phone number so the owner can reach you.
            </p>
            <label className="contact-exchange-field">
              <span>Company or organization 
                <small>Optional</small>
              </span>
              <input name="company" autoComplete="organization" maxLength={120} className="form-input" />
            </label>
            <label className="contact-exchange-field">
              <span>Message 
                <small>Optional</small>
              </span>
              <textarea name="message" rows={3} maxLength={2000} className="form-input contact-exchange-message" />
            </label>
            <div className="contact-exchange-honeypot" aria-hidden="true">
              <label>
                Leave this field empty
                <input name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <label id="contact-exchange-consent" className="contact-exchange-consent">
              <input name="consent" type="checkbox" required />
              <span>
                I agree to share the contact details above with {cardOwnerName}
                . They may use them to respond to my message.
              </span>
            </label>
            {error ? <p role="alert" className="contact-exchange-error">{error}</p> : null}
            <button type="submit" disabled={submitting} className="btn btn-primary min-h-12 w-full">
              {submitting ? <>
                <LoaderCircle aria-hidden="true" size={17} className="animate-spin" />
                Sending…
              </> : <>
                <Send aria-hidden="true" size={17} />
                Send Contact
              </>}
            </button>
          </form>}
        </div>
      </dialog>
    </>;
}
