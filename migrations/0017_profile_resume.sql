-- Optional résumé metadata. Existing profiles remain without a résumé.
ALTER TABLE public_profiles ADD COLUMN resume_storage_key TEXT;
ALTER TABLE public_profiles ADD COLUMN resume_file_name TEXT;
ALTER TABLE public_profiles ADD COLUMN resume_title TEXT;
ALTER TABLE public_profiles ADD COLUMN resume_is_public INTEGER NOT NULL DEFAULT 0;
