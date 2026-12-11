"use client";
import { Check, LoaderCircle, Send, Star } from "lucide-react";
import { useRef, useState } from "react";
import { reviewSubmissionSchema } from "@/lib/validation/reviews";
import { REVIEW_FEEDBACK_MAX, REVIEW_NAME_MAX } from "@/types/reviews";

export function ReviewForm({ slug, ownerName }: { slug: string; ownerName: string }) {
  const submittingRef = useRef(false);
  // One key per filled-in review: retries of the same review are idempotent server-side.
  const submissionKey = useRef<string | null>(null);
  const [rating, setRating] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || sent) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    submissionKey.current ??= window.crypto.randomUUID();
    const parsed = reviewSubmissionSchema.safeParse({ name: String(form.get("name") ?? ""), rating, feedback: String(form.get("feedback") ?? ""), submissionKey: submissionKey.current, website: String(form.get("website") ?? "") });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your review and try again.");
      const field = parsed.error.issues[0]?.path[0];
      if (field === "name" || field === "feedback") formElement.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(`/api/reviews/${encodeURIComponent(slug)}`, { method: "POST", credentials: "omit", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data) });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.error || "Your review could not be sent. Please try again.");
      setSent(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your review could not be sent. Please try again.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  if (sent) return <div className="profile-review-result" role="status">
    <Check aria-hidden="true" size={18} />
    <p>Thank you! Your review will appear after {ownerName} approves it.</p>
  </div>;

  return <form className="profile-review-form" onSubmit={(event) => void submit(event)} onChange={() => { submissionKey.current = null; }} noValidate>
    <h3>Leave a review</h3>
    <fieldset className="profile-review-rating">
      <legend>Rating</legend>
      {[1, 2, 3, 4, 5].map((value) => <label key={value} className={value <= rating ? "is-selected" : undefined}>
        <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} />
        <Star aria-hidden="true" size={24} />
        <span className="sr-only">{value === 1 ? "1 star" : `${value} stars`}</span>
      </label>)}
    </fieldset>
    <label className="contact-exchange-field">
      <span>Your name</span>
      <input name="name" autoComplete="name" maxLength={REVIEW_NAME_MAX} required className="form-input" />
    </label>
    <label className="contact-exchange-field">
      <span>Feedback</span>
      <textarea name="feedback" rows={4} maxLength={REVIEW_FEEDBACK_MAX} required className="form-input contact-exchange-message" />
    </label>
    <div className="contact-exchange-honeypot" aria-hidden="true">
      <label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label>
    </div>
    <p className="profile-review-note">Reviews are shown after the card owner approves them.</p>
    {error ? <p className="profile-review-error" role="alert">{error}</p> : null}
    <button type="submit" className="btn btn-primary min-h-11" disabled={submitting}>
      {submitting ? <LoaderCircle aria-hidden="true" size={17} className="animate-spin" /> : <Send aria-hidden="true" size={17} />}
      {submitting ? "Sending…" : "Submit review"}
    </button>
  </form>;
}
