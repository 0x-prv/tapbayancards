-- Store optional owner-managed expertise alongside the existing profile without
-- changing any existing card, media, or profile data.
ALTER TABLE public_profiles ADD COLUMN skills_json TEXT;
ALTER TABLE public_profiles ADD COLUMN certifications_json TEXT;
