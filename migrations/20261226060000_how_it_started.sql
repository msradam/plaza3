-- What somebody else would need in order to do the same: how it started, and when. Also a moment for stories that fit none of the eight.
alter table public.stories
  add column started text check (char_length(started) <= 140 and char_length(btrim(started)) >= 5),
  add column day smallint check (day between 0 and 6),
  add column part text check (part in ('morning', 'afternoon', 'evening', 'late')),
  drop constraint stories_moment_check,
  add constraint stories_moment_check check (moment in ('relationship_initiation','equalizer','communication_activity','active_passive',
    'reciprocity','people_over_place','playful_mood','cognitive_separation','other')),
  add constraint no_contact_details_in_started check (
    started !~* '(https?://|www\.)' and started !~* '[^[:space:]@]+@[^[:space:]@]+\.[a-z]{2,}' and started !~ '([0-9][ ().+-]*){10}'
    and started !~* '\m[a-z0-9-]+\.(com|net|org|info|io|shop|xyz|ru|nyc|app)\M');
comment on column public.stories.day is '0 is Sunday';
grant select (started, day, part), insert (started, day, part) on public.stories to anon, authenticated;
