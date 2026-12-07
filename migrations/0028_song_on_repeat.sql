ALTER TABLE public_profiles ADD COLUMN song_on_repeat_enabled INTEGER NOT NULL DEFAULT 0 CHECK (song_on_repeat_enabled IN (0, 1));
ALTER TABLE public_profiles ADD COLUMN song_on_repeat_title TEXT NOT NULL DEFAULT '' CHECK (length(song_on_repeat_title) <= 100);
ALTER TABLE public_profiles ADD COLUMN song_on_repeat_artist TEXT NOT NULL DEFAULT '' CHECK (length(song_on_repeat_artist) <= 80);
ALTER TABLE public_profiles ADD COLUMN song_on_repeat_url TEXT NOT NULL DEFAULT '' CHECK (length(song_on_repeat_url) <= 2048);
