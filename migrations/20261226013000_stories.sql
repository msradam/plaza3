-- One true moment at one place. Anyone may read approved stories and leave a new one, which waits for approval.
create table public.stories (
  id         uuid primary key default gen_random_uuid(),
  place_id   text not null check (place_id ~ '^[nwr][0-9]{1,15}$'),
  moment     text not null check (moment in ('relationship_initiation','equalizer','communication_activity','active_passive',
                                             'reciprocity','people_over_place','playful_mood','cognitive_separation')),
  body       text not null check (char_length(btrim(body)) between 15 and 400 and body !~* '(https?://|www\.)'),
  quote      text not null check (char_length(btrim(quote)) between 2 and 400),
  joins      uuid references public.stories(id) on delete set null,
  status     text not null default 'pending' check (status in ('pending','approved','declined')),
  example    boolean not null default false,
  created_at timestamptz not null default now(),
  constraint quote_is_in_body check (position(quote in body) > 0)
);
create index stories_place_idx on public.stories (place_id) where status = 'approved';
create index stories_joins_idx on public.stories (joins);
alter table public.stories enable row level security;

create policy stories_read_approved on public.stories for select to anon, authenticated using (status = 'approved');
create policy stories_leave_one on public.stories for insert to anon, authenticated
  with check (status = 'pending' and not example
              and (joins is null or exists (select 1 from public.stories s where s.id = joins and s.status = 'approved')));

grant select (id, place_id, moment, body, quote, joins, example, status, created_at) on public.stories to anon, authenticated;
grant insert (place_id, moment, body, quote, joins) on public.stories to anon, authenticated;

-- The platform has no rate limits, so the box closes for the hour once 60 stories are waiting. Counting rows that visitors
-- cannot see needs the owner's rights, so the function lives in a schema the Data API does not serve.
create schema private;
create function private.stories_box_is_open() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.stories where status = 'pending' and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'The story box is full for now' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.stories_box_is_open() from public;
create trigger stories_box_is_open before insert on public.stories for each row execute function private.stories_box_is_open();
