-- Christmas mode: owner-written greeting, note and gift accounts, stored as JSON.
-- NULL means Christmas mode was never set up (off).
ALTER TABLE public_profiles ADD COLUMN christmas_json TEXT;
