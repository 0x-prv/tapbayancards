import { Star } from "lucide-react";
import { ReviewForm } from "@/components/profile/review-form";
import { summarizeReviews, type PublicReviewsData } from "@/types/reviews";

export function ReviewStars({ rating, size = 15 }: { rating: number; size?: number }) {
  return <span className="profile-review-stars" role="img" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((value) => <Star key={value} aria-hidden="true" size={size} className={value <= rating ? "is-filled" : undefined} />)}
  </span>;
}

/** Approved reviews only. `data` is undefined outside the live public page (e.g. the owner's preview). */
export function ProfileReviews({ data, slug, ownerName }: { data?: PublicReviewsData; slug: string; ownerName: string }) {
  if (!data) return <p className="profile-review-note">Approved reviews and the review form appear here on your public card.</p>;
  const summary = summarizeReviews(data.reviews);
  return <div className="profile-reviews">
    {summary ? <div className="profile-review-summary">
      <span className="profile-review-average">{summary.average.toFixed(1)}</span>
      <div>
        <ReviewStars rating={Math.round(summary.average)} size={17} />
        <p>{summary.count === 1 ? "1 review" : `${summary.count} reviews`}</p>
      </div>
    </div> : null}
    {data.reviews.length ? <ul className="profile-review-list">
      {data.reviews.map((review) => <li className="profile-review-item" key={review.id}>
        <div className="profile-review-item-heading">
          <h3>{review.name}</h3>
          <ReviewStars rating={review.rating} />
        </div>
        <p>{review.feedback}</p>
      </li>)}
    </ul> : null}
    {data.acceptingSubmissions ? <ReviewForm slug={slug} ownerName={ownerName} /> : <p className="profile-review-note">This profile is not accepting new reviews right now.</p>}
  </div>;
}
