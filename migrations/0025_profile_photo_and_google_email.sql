ALTER TABLE public_profiles ADD COLUMN profile_photo_shape TEXT NOT NULL DEFAULT 'circle'
  CHECK (profile_photo_shape IN ('circle', 'square'));
ALTER TABLE public_profiles ADD COLUMN profile_photo_soft_fade INTEGER NOT NULL DEFAULT 0
  CHECK (profile_photo_soft_fade IN (0, 1));
-- Keep the exact appearance older CSS rendered: rounded square with a soft edge.
UPDATE public_profiles SET profile_photo_shape = 'square', profile_photo_soft_fade = 1;
ALTER TABLE google_owner_accounts ADD COLUMN verified_email TEXT;
