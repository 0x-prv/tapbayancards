-- Add crop framing metadata without changing or re-uploading existing media.
ALTER TABLE public_profiles ADD COLUMN profile_image_adjustment_json TEXT;
ALTER TABLE public_profiles ADD COLUMN cover_image_adjustment_json TEXT;
ALTER TABLE portfolio_project_images ADD COLUMN adjustment_json TEXT;
ALTER TABLE portfolio_images ADD COLUMN adjustment_json TEXT;
