-- Anybody may try the note check from the About page. The words are kept nowhere: this function is never given them.
-- Only the try is counted, in the table that already counts notes, under the same visitor code and the same hour,
-- so one visitor gets what leave_entry allows: five an hour and fifteen a day.
-- Each try costs one call to the model, so all visitors together get a fixed number a day. After that nobody's try reaches the model.

-- Counts one try, or refuses it: 'go' when the model may be asked, 'slow' when this visitor has had enough, 'full' when everybody together has.
-- It runs with the owner's rights because its callers have none, so it refuses anybody without the gate key, as leave_entry does.
create function public.try_check(gate text, visitors text[]) returns text
language plpgsql security definer set search_path = '' as $$
declare
  -- The most tries in a day for all visitors together. Each is one paid call to the model. To change it, write a new migration.
  most constant int := 200;
  recent int;
  today int;
begin
  if not exists (select 1 from private.gates g where g.hash = encode(sha256(convert_to(coalesce(try_check.gate, ''), 'UTF8')), 'hex')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if cardinality(visitors) is distinct from 2 then
    raise exception 'Malformed try' using errcode = '22023';
  end if;
  delete from private.visits v where v.at < now() - interval '2 days';

  -- One try at a time for everybody, or many sent together would each be counted as the last one allowed.
  perform pg_advisory_xact_lock(hashtextextended('try', 0));

  select count(*) filter (where v.at > now() - interval '1 hour'), count(*) into recent, today
    from private.visits v where v.visitor = any(visitors) and v.kind = 'try' and v.at > now() - interval '1 day';
  if recent >= 5 or today >= 15 then return 'slow'; end if;
  if (select count(*) from private.visits v where v.kind = 'try' and v.at > now() - interval '1 day') >= most then return 'full'; end if;

  insert into private.visits (visitor, kind) values (visitors[1], 'try');
  return 'go';
end $$;
revoke all on function public.try_check(text, text[]) from public, authenticated;
grant execute on function public.try_check(text, text[]) to anon;
