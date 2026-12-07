ALTER TABLE public_profiles ADD COLUMN receive_payments_enabled INTEGER NOT NULL DEFAULT 0 CHECK (receive_payments_enabled IN (0, 1));

CREATE TABLE payment_methods (
  profile_id TEXT NOT NULL REFERENCES public_profiles(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('gcash', 'maya', 'bank-transfer', 'qr-ph')),
  storage_key TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  bank_name TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (profile_id, method)
);

CREATE TABLE staged_payment_media (
  storage_key TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_staged_payment_media_card_created ON staged_payment_media(card_id, created_at);
