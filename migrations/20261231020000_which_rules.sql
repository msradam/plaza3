-- A receipt can be checked at home: About prints the rules the safety model is given and the model's name, and a note keeps which ones read it.
-- The first 8 hex characters of the SHA-256 of the rules, a space, and the model's name, as the server sent them. Null when no model gave the answer.
alter table public.stories add column rules text check (char_length(rules) <= 120);
-- Reviewers may read it, as they read `checked`. Visitors get no grant, so they still read approved notes and nothing else.
grant select (rules) on public.stories to authenticated;

-- As in no_waiting, and it also keeps which rules and model gave the answer. A caller that sends no `rules` is answered as before.
drop function public.answer_about(text, uuid, text);
create function public.answer_about(gate text, note uuid, verdict text, rules text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.gates g where g.hash = encode(sha256(convert_to(coalesce(answer_about.gate, ''), 'UTF8')), 'hex')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if verdict is null or verdict = 'asked' then raise exception 'Malformed answer' using errcode = '22023'; end if;
  update public.stories s set checked = verdict, rules = answer_about.rules,
      status = case when verdict = 'clear' and not exists (select 1 from public.requests r where r.story_id = s.id and not r.handled) then 'approved' else 'declined' end
    where s.id = note and s.status = 'pending' and s.checked = 'asked';
  return exists (select 1 from public.stories s where s.id = note and s.status = 'approved');
end $$;
revoke all on function public.answer_about(text, uuid, text, text) from public, authenticated;
grant execute on function public.answer_about(text, uuid, text, text) to anon;
