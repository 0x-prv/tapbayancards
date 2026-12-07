CREATE TABLE IF NOT EXISTS google_owner_accounts (
  card_id TEXT PRIMARY KEY NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  google_sub TEXT NOT NULL,
  email_verified INTEGER NOT NULL CHECK (email_verified = 1),
  linked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (google_sub, card_id)
);
CREATE INDEX IF NOT EXISTS idx_google_owner_accounts_sub ON google_owner_accounts(google_sub);

CREATE TABLE IF NOT EXISTS google_oauth_transactions (
  state_hash TEXT PRIMARY KEY NOT NULL,
  nonce_value TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('link', 'recover')),
  card_id TEXT REFERENCES nfc_cards(id) ON DELETE CASCADE,
  owner_session_id TEXT REFERENCES owner_sessions(id) ON DELETE CASCADE,
  return_path TEXT NOT NULL CHECK (return_path IN ('/my-card?section=privacy-security', '/recover')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_google_oauth_transactions_expiry ON google_oauth_transactions(expires_at);

CREATE TABLE IF NOT EXISTS google_recovery_grants (
  token_hash TEXT PRIMARY KEY NOT NULL,
  google_sub TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_google_recovery_grants_expiry ON google_recovery_grants(expires_at);
