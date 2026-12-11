"use client";
import { Check, LoaderCircle, Star, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { REVIEW_APPROVED_LIMIT, type OwnerReview } from "@/types/reviews";

const STATUS_LABELS = { pending: "Awaiting approval", approved: "Approved", rejected: "Rejected" } as const;

function formattedDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

async function fetchOwnerReviews(signal?: AbortSignal): Promise<OwnerReview[]> {
  const response = await fetch("/api/owner/reviews", { credentials: "same-origin", cache: "no-store", signal });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.error || "Reviews could not be loaded.");
  return result.reviews ?? [];
}

/**
 * Moderation acts immediately (it does not wait for Save Changes): reviews are
 * visitor records, not part of the owner's profile draft.
 */
export function ReviewsModeration({ sectionEnabled }: { sectionEnabled: boolean }) {
  const [reviews, setReviews] = useState<OwnerReview[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnerReviews(controller.signal).then((items) => {
      setReviews(items);
      setError("");
    }).catch((loadError) => {
      if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : "Reviews could not be loaded.");
    });
    return () => controller.abort();
  }, []);

  async function act(review: OwnerReview, action: "approved" | "rejected" | "delete") {
    if (busyId) return;
    if (action === "delete" && !window.confirm(`Delete the review from ${review.name}? This cannot be undone.`)) return;
    setBusyId(review.id);
    setError("");
    try {
      const response = await fetch(`/api/owner/reviews/${encodeURIComponent(review.id)}`, action === "delete"
        ? { method: "DELETE", credentials: "same-origin" }
        : { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: action }) });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) throw new Error(result?.error || "Review could not be updated.");
      setReviews(await fetchOwnerReviews());
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Review could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  const approvedCount = reviews?.filter((review) => review.status === "approved").length ?? 0;
  const pending = reviews?.filter((review) => review.status === "pending") ?? [];
  const others = reviews?.filter((review) => review.status !== "pending") ?? [];

  function renderReview(review: OwnerReview) {
    const busy = busyId === review.id;
    return <li className="section-entry-fields owner-review-item" key={review.id}>
      <div className="owner-review-heading">
        <strong>{review.name}</strong>
        <span className="owner-review-rating" aria-label={`${review.rating} out of 5 stars`}>
          {[1, 2, 3, 4, 5].map((value) => <Star key={value} aria-hidden="true" size={14} className={value <= review.rating ? "is-filled" : undefined} />)}
        </span>
      </div>
      <p className="owner-review-feedback">{review.feedback}</p>
      <p className="owner-review-meta">{STATUS_LABELS[review.status]}{formattedDate(review.createdAt) ? ` · ${formattedDate(review.createdAt)}` : ""}</p>
      <div className="owner-review-actions">
        {review.status !== "approved" ? <button type="button" className="btn btn-primary min-h-11" disabled={Boolean(busyId) || approvedCount >= REVIEW_APPROVED_LIMIT} onClick={() => void act(review, "approved")}>
          {busy ? <LoaderCircle aria-hidden="true" size={16} className="animate-spin" /> : <Check aria-hidden="true" size={16} />} Approve
        </button> : null}
        {review.status !== "rejected" ? <button type="button" className="btn btn-outline min-h-11" disabled={Boolean(busyId)} onClick={() => void act(review, "rejected")}>
          <X aria-hidden="true" size={16} /> {review.status === "approved" ? "Hide (reject)" : "Reject"}
        </button> : null}
        <button type="button" className="btn btn-danger min-h-11" disabled={Boolean(busyId)} onClick={() => void act(review, "delete")}>
          <Trash2 aria-hidden="true" size={16} /> Delete
        </button>
      </div>
    </li>;
  }

  return <div className="owner-reviews-moderation">
    {!sectionEnabled ? <p className="editor-section-note">Turn on the Reviews section and save your changes so visitors can leave reviews.</p> : null}
    <p className="editor-section-note">{approvedCount} of {REVIEW_APPROVED_LIMIT} approved reviews shown on your card.{approvedCount >= REVIEW_APPROVED_LIMIT ? " New reviews are paused until you reject or delete one." : ""}</p>
    {error ? <p className="owner-lead-inbox-error" role="alert">{error}</p> : null}
    {reviews === null && !error ? <p className="owner-lead-loading"><LoaderCircle aria-hidden="true" size={16} className="animate-spin" /> Loading reviews…</p> : null}
    {reviews ? <>
      <section className="section-content-group" aria-label="Pending reviews">
        <h3 className="section-content-group-heading">Awaiting approval · {pending.length}</h3>
        {pending.length ? <ul className="owner-review-list">{pending.map(renderReview)}</ul> : <p className="editor-section-note">No reviews are waiting for approval.</p>}
      </section>
      {others.length ? <section className="section-content-group" aria-label="Moderated reviews">
        <h3 className="section-content-group-heading">Approved and rejected · {others.length}</h3>
        <ul className="owner-review-list">{others.map(renderReview)}</ul>
      </section> : null}
    </> : null}
  </div>;
}
