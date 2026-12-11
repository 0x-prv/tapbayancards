-- Professional / Student profile identity (profile type plus student status,
-- school and course). NULL means a profile saved before this column existed,
-- which the application reads as a Professional profile.
ALTER TABLE public_profiles ADD COLUMN identity_json TEXT;

-- An unreleased build briefly stored identity inside section_content_json.
-- Move any such value into the new column and restore section_content_json to
-- its original shape, so earlier application versions can still read it.
UPDATE public_profiles
SET identity_json = json_extract(section_content_json, '$.identity'),
    section_content_json = json_remove(section_content_json, '$.identity')
WHERE json_valid(section_content_json)
  AND json_type(section_content_json, '$.identity') = 'object';
