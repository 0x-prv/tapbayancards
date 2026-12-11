import type { D1Database } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireDatabase } from "./client.ts";
import type { ReviewSubmissionInput } from "@/lib/validation/reviews";
import { REVIEW_APPROVED_LIMIT, REVIEW_PENDING_LIMIT, type OwnerReview, type PublicReview, type PublicReviewsData, type ReviewStatus } from "../../types/reviews.ts";

const NETWORK_SUBMISSION_LIMIT = 3; // per network, across cards, per window
const NETWORK_PENDING_PER_CARD = 2; // pending reviews one network may hold on one card
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_RATE_LIMIT_KEYS = 50_000;
const MAX_REVIEW_ROWS_PER_CARD = 60; // pending + approved + retained rejected
const OWNER_LIST_LIMIT = 100;

export type ReviewSubmissionResult = "created" | "duplicate" | "duplicate-content" | "disabled" | "full" | "capacity" | "pending-exists" | "rate-limited";
export type ReviewModerationResult = "updated" | "not-found" | "limit";

type ReviewRow = { id: string; reviewer_name: string; rating: number; feedback: string; status: string; created_at: string; moderated_at: string | null };
const mapPublicReview = (row: ReviewRow): PublicReview => ({ id: row.id, name: row.reviewer_name, rating: row.rating, feedback: row.feedback, createdAt: row.created_at });

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

// Reuses the Contact Exchange rate secret with a distinct "review|" domain
// prefix so no new deployment secret is required.
// Under `next dev`, .dev.vars secrets reach the Cloudflare env binding but not
// process.env, so read both.
function rateSecret(): string | undefined {
  const fromProcess = process.env.CONTACT_EXCHANGE_RATE_SECRET?.trim();
  if (fromProcess) return fromProcess;
  try {
    const value = (getCloudflareContext({ async: false }).env as unknown as Record<string, unknown>).CONTACT_EXCHANGE_RATE_SECRET;
    return typeof value === "string" ? value.trim() : undefined;
  } catch {
    return undefined;
  }
}

async function hmac(value: string): Promise<string | null> {
  const secret = rateSecret();
  if (!secret || secret.length < 32) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`review|${value}`))));
}

/** True when the card is active and its saved section configuration enables Reviews. */
function reviewsEnabledSql(cardParam: string): string {
  return `EXISTS (SELECT 1 FROM public_profiles p JOIN nfc_cards c ON c.id = p.card_id, json_each(CASE WHEN json_valid(p.sections_config_json) THEN p.sections_config_json ELSE '{}' END, '$.sections') s WHERE p.card_id = ${cardParam} AND c.status = 'active' AND json_extract(s.value, '$.id') = 'reviews' AND json_extract(s.value, '$.enabled') = 1)`;
}

export async function getReviewsCardIdBySlug(slug: string, database?: D1Database): Promise<string | null> {
  const row = await requireDatabase(database).prepare(`SELECT p.card_id FROM public_profiles p WHERE p.slug = ?1 AND ${reviewsEnabledSql("p.card_id")}`).bind(slug).first<{ card_id: string }>();
  return row?.card_id ?? null;
}

export async function listPublicReviews(cardId: string, database?: D1Database): Promise<PublicReviewsData> {
  const result = await requireDatabase(database).prepare("SELECT id, reviewer_name, rating, feedback, status, created_at, moderated_at FROM profile_reviews WHERE card_id = ?1 AND status = 'approved' ORDER BY created_at DESC, id DESC LIMIT ?2").bind(cardId, REVIEW_APPROVED_LIMIT).all<ReviewRow>();
  const reviews = result.results.map(mapPublicReview);
  return { reviews, acceptingSubmissions: reviews.length < REVIEW_APPROVED_LIMIT };
}

export async function listOwnerReviews(cardId: string, database?: D1Database): Promise<{ reviews: OwnerReview[]; approvedCount: number; pendingCount: number }> {
  const result = await requireDatabase(database).prepare("SELECT id, reviewer_name, rating, feedback, status, created_at, moderated_at FROM profile_reviews WHERE card_id = ?1 ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, created_at DESC, id DESC LIMIT ?2").bind(cardId, OWNER_LIST_LIMIT).all<ReviewRow>();
  const reviews = result.results.map((row) => ({ ...mapPublicReview(row), status: row.status as ReviewStatus, moderatedAt: row.moderated_at }));
  return { reviews, approvedCount: reviews.filter((review) => review.status === "approved").length, pendingCount: reviews.filter((review) => review.status === "pending").length };
}

/**
 * Approval is a single conditional UPDATE, so the approved limit holds even
 * when two approvals race. Rejecting is always allowed (it frees a slot).
 */
export async function setReviewStatus(input: { cardId: string; reviewId: string; status: "approved" | "rejected" }, database?: D1Database): Promise<ReviewModerationResult> {
  const db = requireDatabase(database);
  const result = input.status === "approved"
    ? await db.prepare("UPDATE profile_reviews SET status = 'approved', moderated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?1 AND id = ?2 AND (status = 'approved' OR (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1 AND status = 'approved') < ?3)").bind(input.cardId, input.reviewId, REVIEW_APPROVED_LIMIT).run()
    : await db.prepare("UPDATE profile_reviews SET status = 'rejected', moderated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?1 AND id = ?2").bind(input.cardId, input.reviewId).run();
  if (result.meta.changes === 1) return "updated";
  const exists = await db.prepare("SELECT 1 AS found FROM profile_reviews WHERE card_id = ?1 AND id = ?2").bind(input.cardId, input.reviewId).first<{ found: number }>();
  return exists ? "limit" : "not-found";
}

export async function deleteReview(input: { cardId: string; reviewId: string }, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database).prepare("DELETE FROM profile_reviews WHERE card_id = ?1 AND id = ?2").bind(input.cardId, input.reviewId).run();
  return result.meta.changes === 1;
}

/**
 * Every limit is checked inside the same D1 batch (one transaction) that
 * inserts the review, so concurrent submissions cannot pass the limits together.
 */
export async function submitReview(input: Omit<ReviewSubmissionInput, "website"> & { cardId: string; networkAddress?: string | null; now?: Date }, database?: D1Database): Promise<ReviewSubmissionResult> {
  const db = requireDatabase(database);
  const now = input.now ?? new Date();
  const bucketStart = Math.floor(now.getTime() / RATE_WINDOW_MS) * RATE_WINDOW_MS;
  const expiresAt = new Date(bucketStart + RATE_WINDOW_MS).toISOString();
  const networkAddress = input.networkAddress?.trim() || "unavailable";
  if (networkAddress.length > 128) throw new Error("Invalid network address.");
  const [rateKeyHash, submissionKeyHash, networkKeyHash] = await Promise.all([
    hmac(`rate|${new Date(bucketStart).toISOString()}|${networkAddress}`),
    hmac(`submission|${input.cardId}|${input.submissionKey}`),
    hmac(`network|${input.cardId}|${networkAddress}`),
  ]);
  if (!rateKeyHash || !submissionKeyHash || !networkKeyHash) throw new Error("Review rate protection is not configured.");

  // ?1 card, ?2 submission hash, ?3 network hash, ?4 feedback, ?5 approved limit,
  // ?6 pending limit, ?7 per-network pending limit, ?8 row cap.
  const eligible = `${reviewsEnabledSql("?1")}
    AND (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1 AND status = 'approved') < ?5
    AND (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1 AND status = 'pending') < ?6
    AND (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1 AND status = 'pending' AND network_key_hash = ?3) < ?7
    AND (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1) < ?8
    AND NOT EXISTS (SELECT 1 FROM profile_reviews WHERE card_id = ?1 AND submission_key_hash = ?2)
    AND NOT EXISTS (SELECT 1 FROM profile_reviews WHERE card_id = ?1 AND status != 'rejected' AND lower(feedback) = lower(?4))`;
  const shared = [input.cardId, submissionKeyHash, networkKeyHash, input.feedback, REVIEW_APPROVED_LIMIT, REVIEW_PENDING_LIMIT, NETWORK_PENDING_PER_CARD, MAX_REVIEW_ROWS_PER_CARD];

  const results = await db.batch([
    db.prepare("DELETE FROM profile_review_rate_limits WHERE rate_key_hash IN (SELECT rate_key_hash FROM profile_review_rate_limits WHERE window_expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now') LIMIT 100)"),
    // Rejected reviews are kept for a while so the owner can review the decision, then pruned.
    db.prepare("DELETE FROM profile_reviews WHERE card_id = ?1 AND status = 'rejected' AND moderated_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')").bind(input.cardId),
    db.prepare(`INSERT INTO profile_review_rate_limits (rate_key_hash, window_expires_at, submission_count) SELECT ?9, ?10, 1 WHERE ${eligible} AND (EXISTS (SELECT 1 FROM profile_review_rate_limits WHERE rate_key_hash = ?9) OR (SELECT COUNT(*) FROM profile_review_rate_limits) < ?11) ON CONFLICT(rate_key_hash) DO UPDATE SET submission_count = profile_review_rate_limits.submission_count + 1 WHERE profile_review_rate_limits.submission_count < ?12`).bind(...shared, rateKeyHash, expiresAt, MAX_RATE_LIMIT_KEYS, NETWORK_SUBMISSION_LIMIT),
    db.prepare(`INSERT INTO profile_reviews (id, card_id, reviewer_name, rating, feedback, status, submission_key_hash, network_key_hash) SELECT ?9, ?1, ?10, ?11, ?4, 'pending', ?2, ?3 WHERE changes() = 1 AND ${eligible} ON CONFLICT(card_id, submission_key_hash) DO NOTHING`).bind(...shared, crypto.randomUUID(), input.name, input.rating),
  ]);
  if (results[3]?.meta.changes === 1) return "created";

  const counts = await db.prepare(`SELECT
      EXISTS (SELECT 1 FROM profile_reviews WHERE card_id = ?1 AND submission_key_hash = ?2) AS existing,
      ${reviewsEnabledSql("?1")} AS enabled,
      (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1 AND status = 'approved') AS approved,
      (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1 AND status = 'pending') AS pending,
      (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1) AS total,
      (SELECT COUNT(*) FROM profile_reviews WHERE card_id = ?1 AND status = 'pending' AND network_key_hash = ?3) AS network_pending,
      EXISTS (SELECT 1 FROM profile_reviews WHERE card_id = ?1 AND status != 'rejected' AND lower(feedback) = lower(?4)) AS same_feedback`).bind(input.cardId, submissionKeyHash, networkKeyHash, input.feedback)
    .first<{ existing: number; enabled: number; approved: number; pending: number; total: number; network_pending: number; same_feedback: number }>();
  if (counts?.existing) return "duplicate";
  if (!counts?.enabled) return "disabled";
  if (counts.approved >= REVIEW_APPROVED_LIMIT) return "full";
  if (counts.same_feedback) return "duplicate-content";
  if (counts.network_pending >= NETWORK_PENDING_PER_CARD) return "pending-exists";
  if (counts.pending >= REVIEW_PENDING_LIMIT || counts.total >= MAX_REVIEW_ROWS_PER_CARD) return "capacity";
  return "rate-limited";
}
