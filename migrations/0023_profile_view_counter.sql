ALTER TABLE public_profiles ADD COLUMN profile_view_count INTEGER NOT NULL DEFAULT 0 CHECK (profile_view_count >= 0);
ALTER TABLE public_profiles ADD COLUMN show_profile_views INTEGER NOT NULL DEFAULT 1 CHECK (show_profile_views IN (0, 1));

CREATE TABLE IF NOT EXISTS profile_view_dedup (
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  daily_key_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (card_id, daily_key_hash)
);

CREATE INDEX IF NOT EXISTS idx_profile_view_dedup_expiry ON profile_view_dedup(card_id, expires_at);
