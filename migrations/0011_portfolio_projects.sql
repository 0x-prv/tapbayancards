-- Additive portfolio project model. Existing portfolio_images rows remain intact
-- and are copied into one-image legacy projects for the new application paths.
CREATE TABLE IF NOT EXISTS portfolio_projects (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES public_profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  description TEXT NOT NULL DEFAULT '',
  project_date TEXT,
  external_url TEXT,
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS portfolio_project_images (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES portfolio_projects(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  image_url TEXT,
  alt_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_portfolio_projects_profile_order ON portfolio_projects(profile_id, sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_portfolio_projects_featured ON portfolio_projects(profile_id, featured, sort_order);
CREATE INDEX IF NOT EXISTS idx_portfolio_project_images_project_order ON portfolio_project_images(project_id, sort_order, created_at);

INSERT INTO portfolio_projects (id, profile_id, title, category, description, sort_order, created_at, updated_at)
SELECT 'legacy-' || image.id, image.profile_id, image.title, 'General', '', image.sort_order, image.created_at, image.updated_at
FROM portfolio_images image
WHERE NOT EXISTS (SELECT 1 FROM portfolio_projects project WHERE project.id = 'legacy-' || image.id);

INSERT INTO portfolio_project_images (id, project_id, storage_key, image_url, alt_text, sort_order, created_at, updated_at)
SELECT image.id, 'legacy-' || image.id, image.storage_key, image.image_url, image.alt_text, 0, image.created_at, image.updated_at
FROM portfolio_images image
WHERE NOT EXISTS (SELECT 1 FROM portfolio_project_images project_image WHERE project_image.id = image.id);
