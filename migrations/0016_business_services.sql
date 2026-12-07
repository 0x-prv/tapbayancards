-- Optional business profile content; existing personal profiles remain unchanged.
ALTER TABLE public_profiles ADD COLUMN business_name TEXT;
ALTER TABLE public_profiles ADD COLUMN business_description TEXT;
ALTER TABLE public_profiles ADD COLUMN business_logo_url TEXT;
ALTER TABLE public_profiles ADD COLUMN business_website TEXT;
ALTER TABLE public_profiles ADD COLUMN business_services_json TEXT;
ALTER TABLE public_profiles ADD COLUMN business_links_json TEXT;
