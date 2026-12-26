-- A visit had the same time, to the microsecond, as the story saved with it, so the two could be matched.
-- The next full hour is kept instead. The hourly allowance therefore takes between one and two hours to come back.
alter table private.visits alter column at set default date_trunc('hour', now()) + interval '1 hour';
update private.visits set at = date_trunc('hour', at) + interval '1 hour';
