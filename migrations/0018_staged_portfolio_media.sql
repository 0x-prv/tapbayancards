CREATE TABLE IF NOT EXISTS staged_portfolio_media (
  storage_key TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_staged_portfolio_media_card_created
  ON staged_portfolio_media(card_id, created_at);
