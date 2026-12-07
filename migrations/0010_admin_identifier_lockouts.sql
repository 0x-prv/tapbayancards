-- Account-wide login throttling: counts failed admin logins per identifier across
-- all IP addresses. Keys are SHA-256 hashes of the normalized identifier, so
-- identifiers are not stored in plaintext here.
CREATE TABLE IF NOT EXISTS admin_identifier_lockouts (
  identifier_hash TEXT PRIMARY KEY NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0 CHECK (failures >= 0),
  window_started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  locked_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_identifier_lockouts_locked ON admin_identifier_lockouts(locked_until);
