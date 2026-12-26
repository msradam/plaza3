-- The first length check ignored spaces at the ends, so a story could carry megabytes of them. Contact details never belong in a story.
alter table public.stories
  add constraint body_size check (char_length(body) <= 400),
  add constraint no_contact_details check (
    body !~* '[^[:space:]@]+@[^[:space:]@]+\.[a-z]{2,}'
    and body !~ '([0-9][ ().+-]*){10}'
    and body !~* '\m[a-z0-9-]+\.(com|net|org|info|io|shop|xyz|ru|nyc|app)\M');
