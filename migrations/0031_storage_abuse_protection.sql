CREATE TABLE IF NOT EXISTS staged_media (
  storage_key TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  media_kind TEXT NOT NULL CHECK (media_kind IN ('profile', 'cover', 'portfolio', 'business-logo', 'payment-qr', 'resume')),
  byte_size INTEGER NOT NULL DEFAULT 0 CHECK (byte_size >= 0 AND byte_size <= 33554432),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+24 hours')),
  cleanup_token TEXT,
  cleanup_lease_until TEXT
);
CREATE INDEX IF NOT EXISTS idx_staged_media_expiry ON staged_media(expires_at, cleanup_lease_until);
CREATE INDEX IF NOT EXISTS idx_staged_media_card ON staged_media(card_id, created_at);

CREATE TABLE IF NOT EXISTS media_cleanup_queue (
  storage_key TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  cleanup_token TEXT,
  cleanup_lease_until TEXT
);
CREATE INDEX IF NOT EXISTS idx_media_cleanup_queue_lease ON media_cleanup_queue(cleanup_lease_until, created_at);

INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind, created_at, expires_at)
SELECT storage_key, card_id, 'portfolio', created_at, strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+24 hours') FROM staged_portfolio_media;
INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind, created_at, expires_at)
SELECT storage_key, card_id, 'payment-qr', created_at, strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+24 hours') FROM staged_payment_media;
CREATE TRIGGER IF NOT EXISTS staged_portfolio_media_to_unified_insert
AFTER INSERT ON staged_portfolio_media
BEGIN
  INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind, created_at, expires_at)
  VALUES (NEW.storage_key, NEW.card_id, 'portfolio', NEW.created_at, strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+24 hours'));
END;
CREATE TRIGGER IF NOT EXISTS staged_portfolio_media_to_unified_delete
AFTER DELETE ON staged_portfolio_media
BEGIN
  DELETE FROM staged_media WHERE storage_key = OLD.storage_key AND card_id = OLD.card_id AND media_kind = 'portfolio';
END;
CREATE TRIGGER IF NOT EXISTS staged_payment_media_to_unified_insert
AFTER INSERT ON staged_payment_media
BEGIN
  INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind, created_at, expires_at)
  VALUES (NEW.storage_key, NEW.card_id, 'payment-qr', NEW.created_at, strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+24 hours'));
END;
CREATE TRIGGER IF NOT EXISTS staged_payment_media_to_unified_delete
AFTER DELETE ON staged_payment_media
BEGIN
  DELETE FROM staged_media WHERE storage_key = OLD.storage_key AND card_id = OLD.card_id AND media_kind = 'payment-qr';
END;

CREATE TABLE IF NOT EXISTS owner_upload_rate_limits (
  card_id TEXT PRIMARY KEY NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  stored_count INTEGER NOT NULL DEFAULT 0 CHECK (stored_count >= 0),
  reserved_count INTEGER NOT NULL DEFAULT 0 CHECK (reserved_count >= 0),
  hour_started_at TEXT NOT NULL,
  hour_request_count INTEGER NOT NULL DEFAULT 0 CHECK (hour_request_count >= 0),
  hour_stored_count INTEGER NOT NULL DEFAULT 0 CHECK (hour_stored_count >= 0),
  hour_reserved_count INTEGER NOT NULL DEFAULT 0 CHECK (hour_reserved_count >= 0)
);
CREATE INDEX IF NOT EXISTS idx_owner_upload_rate_window ON owner_upload_rate_limits(window_started_at);

CREATE TABLE IF NOT EXISTS google_recovery_rate_limits (
  key_hash TEXT PRIMARY KEY NOT NULL,
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0)
);
CREATE INDEX IF NOT EXISTS idx_google_recovery_rate_window ON google_recovery_rate_limits(window_started_at);
