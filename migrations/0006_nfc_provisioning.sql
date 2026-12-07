ALTER TABLE nfc_cards ADD COLUMN activation_secret_hash TEXT;
ALTER TABLE nfc_cards ADD COLUMN activation_secret_created_at TEXT;
ALTER TABLE nfc_cards ADD COLUMN provisioning_request_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cards_activation_secret_hash ON nfc_cards(activation_secret_hash) WHERE activation_secret_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cards_provisioning_request_key ON nfc_cards(provisioning_request_key) WHERE provisioning_request_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS provisioning_requests (
  idempotency_key TEXT PRIMARY KEY NOT NULL,
  admin_user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  request_hash TEXT NOT NULL,
  card_ids_json TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_provisioning_requests_admin ON provisioning_requests(admin_user_id, created_at);
