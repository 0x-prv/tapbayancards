ALTER TABLE public_profiles ADD COLUMN profile_status_type TEXT
  CHECK (profile_status_type IS NULL OR profile_status_type IN ('at-work', 'available-for-work', 'open-for-projects', 'in-a-meeting', 'away', 'traveling', 'on-a-break', 'at-the-gym', 'sleeping', 'song-on-repeat', 'custom'));
ALTER TABLE public_profiles ADD COLUMN profile_status_text TEXT NOT NULL DEFAULT '' CHECK (length(profile_status_text) <= 60);
ALTER TABLE public_profiles ADD COLUMN profile_status_icon TEXT NOT NULL DEFAULT 'briefcase'
  CHECK (profile_status_icon IN ('briefcase', 'circle-check', 'laptop', 'calendar', 'moon', 'plane', 'coffee', 'dumbbell', 'bed', 'headphones', 'message-circle', 'heart', 'camera', 'graduation-cap', 'home', 'clock', 'star', 'smile'));
ALTER TABLE public_profiles ADD COLUMN profile_status_duration TEXT NOT NULL DEFAULT '24-hours'
  CHECK (profile_status_duration IN ('1-hour', '8-hours', '24-hours', '7-days', 'until-removed'));
ALTER TABLE public_profiles ADD COLUMN profile_status_expires_at TEXT;
ALTER TABLE public_profiles ADD COLUMN profile_status_changed_at TEXT;

-- Preserve existing enabled Song on Repeat profiles as visible, permanent music statuses.
UPDATE public_profiles
SET profile_status_type = 'song-on-repeat',
    profile_status_text = song_on_repeat_title,
    profile_status_icon = 'headphones',
    profile_status_duration = 'until-removed',
    profile_status_expires_at = NULL,
    profile_status_changed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE song_on_repeat_enabled = 1 AND length(trim(song_on_repeat_title)) > 0;
