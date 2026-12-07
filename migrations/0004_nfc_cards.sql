-- Forward-only corrective migration. The card table is created in 0001_initial.sql
-- because profiles and credentials reference it. Keep this migration idempotent
-- so a fresh database and an already-applied database converge safely.
CREATE INDEX IF NOT EXISTS idx_cards_slug ON nfc_cards(public_slug);
CREATE INDEX IF NOT EXISTS idx_profiles_slug ON public_profiles(slug);
