CREATE TABLE IF NOT EXISTS owner_recovery_tokens (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_by_admin_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_owner_recovery_card ON owner_recovery_tokens(card_id);
CREATE INDEX IF NOT EXISTS idx_owner_recovery_expiry ON owner_recovery_tokens(expires_at);

CREATE TABLE IF NOT EXISTS owner_recovery_attempts (
  key_hash TEXT PRIMARY KEY NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0 CHECK (failures >= 0),
  first_attempt_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  blocked_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_owner_recovery_attempts_blocked ON owner_recovery_attempts(blocked_until);
