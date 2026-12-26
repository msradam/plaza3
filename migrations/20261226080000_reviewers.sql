-- Reviewers are listed by hand. A story is read by one of them before it is public, and its status is all they can change.
create table public.admins (user_id text primary key);
alter table public.admins enable row level security;
create policy admins_see_self on public.admins for select to authenticated using (user_id = (select auth.uid()));
grant select on public.admins to authenticated;

create policy stories_admin_read on public.stories for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy stories_admin_status on public.stories for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
grant update (status) on public.stories to authenticated;

-- Somebody asks for a story to be taken down, or says a place should not be on the map. Only reviewers read these, and nothing is hidden by itself.
create table public.requests (
  id         uuid primary key,
  story_id   uuid references public.stories(id) on delete cascade,
  place_id   text check (place_id ~ '^[nwr][0-9]{1,15}$'),
  reason     text not null,
  note       text check (char_length(note) <= 300),
  handled    boolean not null default false,
  created_at timestamptz not null default now(),
  constraint about_one_thing check (case
    when story_id is not null then place_id is null and reason in ('wrote', 'about_me', 'my_place', 'other')
    else place_id is not null and reason in ('closed', 'booking', 'no_seats', 'other') end)
);
create index requests_story_idx on public.requests (story_id);
alter table public.requests enable row level security;
create policy requests_admin_read on public.requests for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy requests_admin_handled on public.requests for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
grant select, update (handled) on public.requests to authenticated;
