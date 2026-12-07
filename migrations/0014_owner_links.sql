CREATE TABLE IF NOT EXISTS owner_links (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_by_admin_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_links_active_card
  ON owner_links(card_id) WHERE revoked_at IS NULL;

