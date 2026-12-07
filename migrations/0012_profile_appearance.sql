ALTER TABLE public_profiles ADD COLUMN appearance_mode TEXT NOT NULL DEFAULT 'light' CHECK (appearance_mode IN ('light', 'dark'));
