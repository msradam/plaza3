-- A safety model may read a waiting note first. A clear pass makes it public. For anything else, silence included, it goes on waiting for a person.
-- null: no model was asked. 'asked': it was, and has not answered. 'clear': it found nothing. The rest name the rule that held the note.
alter table public.stories add column checked text check (checked in ('asked', 'clear', 'person', 'insult', 'claim', 'sexual', 'ad', 'unsure'));
grant select (checked) on public.stories to authenticated;

-- Hands the server a waiting note's words, once. Sending the same note again therefore cannot buy a second look,
-- and what the model reads is what was kept, whatever the second request says.
create function public.ask_about(gate text, note uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  words text;
begin
  if not exists (select 1 from private.gates g where g.hash = encode(sha256(convert_to(coalesce(ask_about.gate, ''), 'UTF8')), 'hex')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.stories s set checked = 'asked' where s.id = note and s.status = 'pending' and s.checked is null and not s.example
    returning concat_ws(E'\n', s.body, s.started) into words;
  return words;
end $$;

-- Keeps the answer. It can only publish a note that is still waiting, that was asked about, and that nobody has asked us to remove.
create function public.answer_about(gate text, note uuid, verdict text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.gates g where g.hash = encode(sha256(convert_to(coalesce(answer_about.gate, ''), 'UTF8')), 'hex')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if verdict is null or verdict = 'asked' then raise exception 'Malformed answer' using errcode = '22023'; end if;
  update public.stories s set checked = verdict,
      status = case when verdict = 'clear' and not exists (select 1 from public.requests r where r.story_id = s.id and not r.handled) then 'approved' else s.status end
    where s.id = note and s.status = 'pending' and s.checked = 'asked';
  return exists (select 1 from public.stories s where s.id = note and s.status = 'approved');
end $$;

revoke all on function public.ask_about(text, uuid), public.answer_about(text, uuid, text) from public, authenticated;
grant execute on function public.ask_about(text, uuid), public.answer_about(text, uuid, text) to anon;
