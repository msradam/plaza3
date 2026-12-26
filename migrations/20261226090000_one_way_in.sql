-- Stories and requests now come only through the site's own server, which knows who is asking well enough to count.
drop policy stories_leave_one on public.stories;
revoke insert on public.stories from anon, authenticated;
drop trigger stories_box_is_open on public.stories;
drop function private.stories_box_is_open();

-- The Data API does not serve this schema, so nobody can read these two tables through it, reviewers included.
create table private.gates (hash text primary key check (hash ~ '^[0-9a-f]{64}$'));
comment on table private.gates is 'SHA-256 of the key the server shows to leave_entry. scripts/gate.ts makes the row';
create table private.visits (
  visitor text not null check (visitor ~ '^[0-9a-f]{64}$'),
  kind    text not null,
  at      timestamptz not null default now()
);
comment on column private.visits.visitor is 'A keyed hash of an address. The key is not in the database and changes every day';
create index visits_visitor_idx on private.visits (visitor, at);
create index visits_at_idx on private.visits (at);
alter table private.gates enable row level security;
alter table private.visits enable row level security;

-- Saves one story or request. It runs with the owner's rights because its callers have none, so it refuses anybody without the gate key,
-- and it names each column it fills: a status or an example mark in `entry` is ignored.
-- `visitors` is today's hash and then yesterday's, so that midnight does not hand out a fresh allowance.
create function public.leave_entry(gate text, visitors text[], kind text, entry jsonb) returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  entry_id uuid := (entry->>'id')::uuid;
  told uuid;
  recent int;
  today int;
begin
  if not exists (select 1 from private.gates g where g.hash = encode(sha256(convert_to(coalesce(leave_entry.gate, ''), 'UTF8')), 'hex')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if leave_entry.kind is null or leave_entry.kind not in ('story', 'request') or entry_id is null or cardinality(visitors) is distinct from 2 then
    raise exception 'Malformed entry' using errcode = '22023';
  end if;
  delete from private.visits v where v.at < now() - interval '2 days';

  -- One at a time for each visitor, or several sent together would all be counted as the first.
  perform pg_advisory_xact_lock(hashtextextended(visitors[1], 0));

  -- A retry after a lost answer carries the same id.
  if leave_entry.kind = 'story' then
    if exists (select 1 from public.stories s where s.id = entry_id) then
      return case when exists (select 1 from public.stories s where s.id = entry_id and s.body = entry->>'body' and s.place_id = entry->>'place_id') then 'saved' else 'taken' end;
    end if;
  elsif exists (select 1 from public.requests r where r.id = entry_id) then
    return case when exists (select 1 from public.requests r where r.id = entry_id
      and r.story_id is not distinct from (entry->>'story_id')::uuid and r.place_id is not distinct from entry->>'place_id') then 'saved' else 'taken' end;
  end if;

  select count(*) filter (where v.at > now() - interval '1 hour'), count(*) into recent, today
    from private.visits v where v.visitor = any(visitors) and v.kind = leave_entry.kind and v.at > now() - interval '1 day';
  if recent >= 5 or today >= 15 then return 'slow'; end if;
  -- A backstop for everybody together, in case somebody has many addresses.
  if (select count(*) from private.visits v where v.kind = leave_entry.kind and v.at > now() - interval '1 hour') >= 300 then return 'full'; end if;

  if leave_entry.kind = 'story' then
    told := (entry->>'joins')::uuid;
    if told is not null and not exists (select 1 from public.stories s where s.id = told and s.status = 'approved') then return 'gone'; end if;
    insert into public.stories (id, place_id, moment, body, quote, joins, started, day, part)
      values (entry_id, entry->>'place_id', entry->>'moment', entry->>'body', entry->>'quote', told, entry->>'started', (entry->>'day')::smallint, entry->>'part');
  else
    told := (entry->>'story_id')::uuid;
    -- A waiting story can be asked about too: only its writer knows its id.
    if told is not null and not exists (select 1 from public.stories s where s.id = told and s.status <> 'declined') then return 'gone'; end if;
    insert into public.requests (id, story_id, place_id, reason, note) values (entry_id, told, entry->>'place_id', entry->>'reason', entry->>'note');
  end if;
  insert into private.visits (visitor, kind) values (visitors[1], leave_entry.kind);
  return 'saved';
end $$;
revoke all on function public.leave_entry(text, text[], text, jsonb) from public, authenticated;
grant execute on function public.leave_entry(text, text[], text, jsonb) to anon;
