-- Visitor reviews for the optional Reviews section. Only approved rows are
-- public; at most 5 approved rows per card (enforced in queries). Submissions
-- are idempotent per submission key, and per-network hashes bound pending spam.
CREATE TABLE IF NOT EXISTS profile_reviews (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL CHECK (length(reviewer_name) BETWEEN 1 AND 80),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback TEXT NOT NULL CHECK (length(feedback) BETWEEN 1 AND 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  submission_key_hash TEXT NOT NULL,
  network_key_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  moderated_at TEXT,
  UNIQUE (card_id, submission_key_hash)
);

CREATE INDEX IF NOT EXISTS idx_profile_reviews_card_status
  ON profile_reviews(card_id, status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_profile_reviews_card_network
  ON profile_reviews(card_id, network_key_hash, status);

CREATE TABLE IF NOT EXISTS profile_review_rate_limits (
  rate_key_hash TEXT PRIMARY KEY NOT NULL,
  window_expires_at TEXT NOT NULL,
  submission_count INTEGER NOT NULL CHECK (submission_count BETWEEN 1 AND 3)
);

CREATE INDEX IF NOT EXISTS idx_profile_review_rate_expiry
  ON profile_review_rate_limits(window_expires_at);
