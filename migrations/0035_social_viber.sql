-- Adds Viber to the allowed social platforms. SQLite cannot change a CHECK
-- constraint in place, so the table is rebuilt and every saved row is copied.
CREATE TABLE social_links_new (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public_profiles(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'instagram', 'tiktok', 'linkedin', 'youtube', 'website', 'discord', 'whatsapp', 'viber', 'threads', 'x', 'telegram', 'spotify')),
  url TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(profile_id, platform)
);

INSERT INTO social_links_new (id, profile_id, platform, url, enabled, created_at, updated_at)
SELECT id, profile_id, platform, url, enabled, created_at, updated_at FROM social_links;

DROP TABLE social_links;
ALTER TABLE social_links_new RENAME TO social_links;
CREATE INDEX IF NOT EXISTS idx_social_links_profile ON social_links(profile_id);
