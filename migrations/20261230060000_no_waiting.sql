-- Nothing waits for a person now. A note that was looked at is public or declined at once, and asking to remove a note hides it.
-- A note nobody could look at stays pending, where no visitor sees it. Its writer is told so and can send it again.

-- As before, except that a note which is not clear is declined, not left waiting.
create or replace function public.answer_about(gate text, note uuid, verdict text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.gates g where g.hash = encode(sha256(convert_to(coalesce(answer_about.gate, ''), 'UTF8')), 'hex')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if verdict is null or verdict = 'asked' then raise exception 'Malformed answer' using errcode = '22023'; end if;
  update public.stories s set checked = verdict,
      status = case when verdict = 'clear' and not exists (select 1 from public.requests r where r.story_id = s.id and not r.handled) then 'approved' else 'declined' end
    where s.id = note and s.status = 'pending' and s.checked = 'asked';
  return exists (select 1 from public.stories s where s.id = note and s.status = 'approved');
end $$;

-- What the look found, for a writer who sends the same note again: only they know its id, and they get the answer that was kept, not a second look.
-- Null while there is no answer. A note that was public and then taken down says 'unsure', since what the model said no longer decides it.
create function public.look_of(gate text, note uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.gates g where g.hash = encode(sha256(convert_to(coalesce(look_of.gate, ''), 'UTF8')), 'hex')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return (select case when s.status = 'approved' then 'clear'
                      when s.status = 'declined' and s.checked not in ('asked', 'clear') then s.checked
                      when s.status = 'declined' then 'unsure' end
            from public.stories s where s.id = note and not s.example);
end $$;
revoke all on function public.look_of(text, uuid) from public, authenticated;
grant execute on function public.look_of(text, uuid) to anon;

-- Asking to remove a note hides it at once, whoever asks and whatever the reason. A wrong hide costs one note, and a reviewer can put it back.
-- A wrong stay costs somebody more. The limits on requests are the ones in leave_entry: five an hour and fifteen a day for each visitor.
create function private.hide_asked_about() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.stories s set status = 'declined' where s.id = new.story_id and s.status <> 'declined';
  return new;
end $$;
revoke all on function private.hide_asked_about() from public;
create trigger hide_asked_about after insert on public.requests for each row when (new.story_id is not null) execute function private.hide_asked_about();
