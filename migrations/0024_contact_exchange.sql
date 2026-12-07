ALTER TABLE public_profiles ADD COLUMN contact_exchange_enabled INTEGER NOT NULL DEFAULT 0 CHECK (contact_exchange_enabled IN (0, 1));

CREATE TABLE IF NOT EXISTS contact_exchange_leads (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (length(full_name) BETWEEN 1 AND 120),
  email TEXT CHECK (email IS NULL OR length(email) <= 254),
  phone TEXT CHECK (phone IS NULL OR length(phone) <= 40),
  company TEXT CHECK (company IS NULL OR length(company) <= 120),
  message TEXT CHECK (message IS NULL OR length(message) <= 2000),
  consented_at TEXT NOT NULL,
  submission_key_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  read_at TEXT,
  CHECK ((email IS NOT NULL AND length(email) > 0) OR (phone IS NOT NULL AND length(phone) > 0)),
  UNIQUE (card_id, submission_key_hash)
);

CREATE INDEX IF NOT EXISTS idx_contact_exchange_leads_card_created
  ON contact_exchange_leads(card_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_contact_exchange_leads_card_unread
  ON contact_exchange_leads(card_id, read_at, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS contact_exchange_rate_limits (
  rate_key_hash TEXT PRIMARY KEY NOT NULL,
  window_expires_at TEXT NOT NULL,
  submission_count INTEGER NOT NULL CHECK (submission_count BETWEEN 1 AND 5)
);

CREATE INDEX IF NOT EXISTS idx_contact_exchange_rate_expiry
  ON contact_exchange_rate_limits(window_expires_at);
