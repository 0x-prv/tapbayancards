ALTER TABLE public_profiles ADD COLUMN profession_cover_mode TEXT
  CHECK (profession_cover_mode IN ('animated-profession', 'static-profession', 'custom-photo', 'no-cover'));
ALTER TABLE public_profiles ADD COLUMN profession_cover_id TEXT
  CHECK (profession_cover_id IN ('freelancer', 'civil-engineer', 'architect', 'developer', 'graphic-designer', 'photographer', 'business-owner', 'real-estate-agent', 'student', 'healthcare-professional', 'content-creator', 'general-professional'));
ALTER TABLE public_profiles ADD COLUMN profession_cover_label TEXT
  CHECK (profession_cover_label IS NULL OR length(profession_cover_label) <= 80);
ALTER TABLE public_profiles ADD COLUMN profession_cover_accent_color TEXT
  CHECK (profession_cover_accent_color IS NULL OR (length(profession_cover_accent_color) = 7 AND profession_cover_accent_color GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'));
ALTER TABLE public_profiles ADD COLUMN profession_cover_animation_enabled INTEGER
  CHECK (profession_cover_animation_enabled IS NULL OR profession_cover_animation_enabled IN (0, 1));
