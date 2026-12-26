-- "joins" inside the subquery meant the inner row's own column, so every joined story was refused.
alter policy stories_leave_one on public.stories
  with check (status = 'pending' and not example
              and (joins is null or exists (select 1 from public.stories s where s.id = stories.joins and s.status = 'approved')));
