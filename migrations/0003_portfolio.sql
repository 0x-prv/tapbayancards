CREATE TABLE IF NOT EXISTS portfolio_images (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public_profiles(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  image_url TEXT,
  title TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_portfolio_profile_order ON portfolio_images(profile_id, sort_order, created_at);
