ALTER TABLE public_profiles ADD COLUMN profile_status_enabled INTEGER NOT NULL DEFAULT 0
  CHECK (profile_status_enabled IN (0, 1));

-- Existing migrated Song on Repeat statuses were intentionally made public and permanent.
UPDATE public_profiles
SET profile_status_enabled = 1
WHERE profile_status_type IS NOT NULL;
