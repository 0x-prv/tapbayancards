ALTER TABLE public_profiles ADD COLUMN profile_photo_style TEXT NOT NULL DEFAULT 'classic-circle'
  CHECK (profile_photo_style IN ('soft-fade', 'classic-circle', 'rounded-square'));
