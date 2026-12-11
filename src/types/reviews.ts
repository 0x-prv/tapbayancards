/** Approved reviews shown per card. Only approved rows count toward it. */
export const REVIEW_APPROVED_LIMIT = 5;
/** Pending reviews a card holds while awaiting moderation. */
export const REVIEW_PENDING_LIMIT = 10;
export const REVIEW_NAME_MAX = 80;
export const REVIEW_FEEDBACK_MAX = 1000;

export const REVIEW_STATUSES = ["pending", "approved", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export type PublicReview = { id: string; name: string; rating: number; feedback: string; createdAt: string };
export type PublicReviewsData = { reviews: PublicReview[]; acceptingSubmissions: boolean };
export type OwnerReview = PublicReview & { status: ReviewStatus; moderatedAt: string | null };

/** Rating summary for approved reviews; null when there are none. */
export function summarizeReviews(reviews: readonly Pick<PublicReview, "rating">[]): { count: number; average: number } | null {
  const ratings = reviews.map((review) => review.rating).filter((rating) => Number.isInteger(rating) && rating >= 1 && rating <= 5);
  if (!ratings.length) return null;
  const average = Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10;
  return { count: ratings.length, average };
}
