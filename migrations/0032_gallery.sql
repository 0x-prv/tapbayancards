-- Gallery support extends staged media without changing existing rows.
DROP TRIGGER IF EXISTS staged_portfolio_media_to_unified_insert;
DROP TRIGGER IF EXISTS staged_portfolio_media_to_unified_delete;
DROP TRIGGER IF EXISTS staged_payment_media_to_unified_insert;
DROP TRIGGER IF EXISTS staged_payment_media_to_unified_delete;
DROP INDEX IF EXISTS idx_staged_media_expiry;
DROP INDEX IF EXISTS idx_staged_media_card;
ALTER TABLE staged_media RENAME TO staged_media_before_gallery;

CREATE TABLE staged_media (
  storage_key TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  media_kind TEXT NOT NULL CHECK (media_kind IN ('profile', 'cover', 'portfolio', 'business-logo', 'payment-qr', 'resume', 'gallery')),
  byte_size INTEGER NOT NULL DEFAULT 0 CHECK (byte_size >= 0 AND byte_size <= 33554432),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+24 hours')),
  cleanup_token TEXT,
  cleanup_lease_until TEXT
);
INSERT INTO staged_media SELECT * FROM staged_media_before_gallery;
DROP TABLE staged_media_before_gallery;
CREATE INDEX idx_staged_media_expiry ON staged_media(expires_at, cleanup_lease_until);
CREATE INDEX idx_staged_media_card ON staged_media(card_id, created_at);

CREATE TRIGGER staged_portfolio_media_to_unified_insert
AFTER INSERT ON staged_portfolio_media
BEGIN
  INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind, created_at, expires_at)
  VALUES (NEW.storage_key, NEW.card_id, 'portfolio', NEW.created_at, strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+24 hours'));
END;
CREATE TRIGGER staged_portfolio_media_to_unified_delete
AFTER DELETE ON staged_portfolio_media
BEGIN
  DELETE FROM staged_media WHERE storage_key = OLD.storage_key AND card_id = OLD.card_id AND media_kind = 'portfolio';
END;
CREATE TRIGGER staged_payment_media_to_unified_insert
AFTER INSERT ON staged_payment_media
BEGIN
  INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind, created_at, expires_at)
  VALUES (NEW.storage_key, NEW.card_id, 'payment-qr', NEW.created_at, strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+24 hours'));
END;
CREATE TRIGGER staged_payment_media_to_unified_delete
AFTER DELETE ON staged_payment_media
BEGIN
  DELETE FROM staged_media WHERE storage_key = OLD.storage_key AND card_id = OLD.card_id AND media_kind = 'payment-qr';
END;

CREATE TABLE gallery_albums (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
  sort_order INTEGER NOT NULL CHECK (sort_order BETWEEN 0 AND 9),
  cover_photo_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (id, card_id)
);
CREATE INDEX idx_gallery_albums_card_order ON gallery_albums(card_id, sort_order, created_at);

CREATE TABLE gallery_photos (
  id TEXT PRIMARY KEY NOT NULL,
  album_id TEXT NOT NULL,
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  caption TEXT NOT NULL DEFAULT '' CHECK (length(caption) <= 240),
  sort_order INTEGER NOT NULL CHECK (sort_order BETWEEN 0 AND 99),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1600),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 1600),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (album_id, card_id) REFERENCES gallery_albums(id, card_id) ON DELETE CASCADE
);
CREATE INDEX idx_gallery_photos_card_album_order ON gallery_photos(card_id, album_id, sort_order, created_at);
CREATE INDEX idx_gallery_photos_album_order ON gallery_photos(album_id, sort_order, created_at);

CREATE TRIGGER gallery_album_limit_before_insert
BEFORE INSERT ON gallery_albums
WHEN NOT EXISTS (SELECT 1 FROM gallery_albums WHERE id = NEW.id AND card_id = NEW.card_id)
 AND (SELECT COUNT(*) FROM gallery_albums WHERE card_id = NEW.card_id) >= 10
BEGIN
  SELECT RAISE(ABORT, 'gallery album limit exceeded');
END;
CREATE TRIGGER gallery_photo_limit_before_insert
BEFORE INSERT ON gallery_photos
WHEN NOT EXISTS (SELECT 1 FROM gallery_photos WHERE id = NEW.id AND card_id = NEW.card_id)
 AND (SELECT COUNT(*) FROM gallery_photos WHERE card_id = NEW.card_id) >= 100
BEGIN
  SELECT RAISE(ABORT, 'gallery photo limit exceeded');
END;
CREATE TRIGGER gallery_album_limit_before_card_move
BEFORE UPDATE OF card_id ON gallery_albums
WHEN NEW.card_id != OLD.card_id
 AND (SELECT COUNT(*) FROM gallery_albums WHERE card_id = NEW.card_id) >= 10
BEGIN
  SELECT RAISE(ABORT, 'gallery album limit exceeded');
END;
CREATE TRIGGER gallery_photo_limit_before_card_move
BEFORE UPDATE OF card_id ON gallery_photos
WHEN NEW.card_id != OLD.card_id
 AND (SELECT COUNT(*) FROM gallery_photos WHERE card_id = NEW.card_id) >= 100
BEGIN
  SELECT RAISE(ABORT, 'gallery photo limit exceeded');
END;
CREATE TRIGGER gallery_cover_photo_guard_before_insert
BEFORE INSERT ON gallery_albums
WHEN NEW.cover_photo_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM gallery_photos WHERE id = NEW.cover_photo_id AND album_id = NEW.id AND card_id = NEW.card_id)
BEGIN
  SELECT RAISE(ABORT, 'gallery cover must belong to its album');
END;
CREATE TRIGGER gallery_cover_photo_guard_before_update
BEFORE UPDATE OF cover_photo_id ON gallery_albums
WHEN NEW.cover_photo_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM gallery_photos WHERE id = NEW.cover_photo_id AND album_id = NEW.id AND card_id = NEW.card_id)
BEGIN
  SELECT RAISE(ABORT, 'gallery cover must belong to its album');
END;
CREATE TRIGGER gallery_cover_photo_clear_after_delete
AFTER DELETE ON gallery_photos
BEGIN
  UPDATE gallery_albums SET cover_photo_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id = OLD.album_id AND card_id = OLD.card_id AND cover_photo_id = OLD.id;
END;

-- A batch has one immutable declared size and each selected position can be staged once.
CREATE TABLE gallery_upload_batches (
  card_id TEXT NOT NULL REFERENCES nfc_cards(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL,
  photo_count INTEGER NOT NULL CHECK (photo_count BETWEEN 1 AND 20),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+24 hours')),
  PRIMARY KEY (card_id, batch_id)
);
CREATE INDEX idx_gallery_upload_batches_expiry ON gallery_upload_batches(expires_at);
CREATE TABLE gallery_upload_batch_items (
  card_id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  item_index INTEGER NOT NULL CHECK (item_index BETWEEN 0 AND 19),
  storage_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (card_id, batch_id, item_index),
  FOREIGN KEY (card_id, batch_id) REFERENCES gallery_upload_batches(card_id, batch_id) ON DELETE CASCADE
);
CREATE TRIGGER gallery_upload_batch_photo_count_immutable
BEFORE UPDATE OF photo_count ON gallery_upload_batches
WHEN NEW.photo_count != OLD.photo_count
BEGIN
  SELECT RAISE(ABORT, 'gallery upload batch photo_count is immutable');
END;
CREATE TRIGGER gallery_upload_batch_item_count_before_insert
BEFORE INSERT ON gallery_upload_batch_items
WHEN NEW.item_index >= COALESCE((SELECT photo_count FROM gallery_upload_batches WHERE card_id = NEW.card_id AND batch_id = NEW.batch_id), 0)
BEGIN
  SELECT RAISE(ABORT, 'gallery upload batch item exceeds declared photo_count');
END;
CREATE TRIGGER gallery_upload_batch_item_count_before_update
BEFORE UPDATE OF card_id, batch_id, item_index ON gallery_upload_batch_items
WHEN NEW.item_index >= COALESCE((SELECT photo_count FROM gallery_upload_batches WHERE card_id = NEW.card_id AND batch_id = NEW.batch_id), 0)
BEGIN
  SELECT RAISE(ABORT, 'gallery upload batch item exceeds declared photo_count');
END;

-- Preserve every existing preference, but keep Gallery off on existing cards.
UPDATE public_profiles
SET sections_config_json = json_insert(
  sections_config_json,
  '$.sections[#]',
  json_object(
    'id', 'gallery',
    'type', 'gallery',
    'title', 'Gallery',
    'icon', 'camera',
    'enabled', json('false'),
    'order', (SELECT COALESCE(MAX(json_extract(section.value, '$.order')) + 1, 0) FROM json_each(public_profiles.sections_config_json, '$.sections') AS section)
  )
)
WHERE json_valid(sections_config_json)
  AND json_extract(sections_config_json, '$.version') = 1
  AND json_type(sections_config_json, '$.sections') = 'array'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(public_profiles.sections_config_json, '$.sections') AS section
    WHERE json_extract(section.value, '$.id') = 'gallery'
  );
