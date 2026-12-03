-- Replaces the free-text note on a place report with a reason from a short list. A note could hold
-- names, personal details or hurtful text, so it was never shown. A reason from a fixed list can be
-- shown on the map to every signed-in user.
--
-- The list comes from the research on why people feel unsafe at night and the reason screen in the
-- prototype. Only "unsafe" and "other" reports have reasons; the other categories already say
-- enough. A reason is always optional, so reporting stays quick while walking.
--
-- Decided by the group: notes that are already stored are deleted, not shown or kept.
--
-- Run after 0028_anonymous_reports.sql.

begin;

alter table public.reports
  add column reason text check (
    reason is null
    or (category = 'unsafe' and reason in (
      'harassment',
      'being_followed',
      'threatening_behaviour',
      'fighting_nearby',
      'unwanted_approach',
      'other'
    ))
    or (category = 'other' and reason in ('unsafe_path', 'other'))
  );

-- Every signed-in user may read the reason, like the category. Nothing else changes in the rights.
grant select (reason) on public.reports to authenticated;

-- The old function takes a note. A new parameter name needs a new function, so drop it first.
drop function public.report_place(text, double precision, double precision, text);

-- Deletes the stored notes together with the column.
alter table public.reports drop column note;

-- Same as in 0028_anonymous_reports.sql, with a reason instead of a note.
create function public.report_place(
  category text,
  lat double precision,
  lng double precision,
  reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform public.prepare_report();

  -- The check on reports.reason refuses a reason that does not belong to the category.
  insert into public.reports (category, lat, lng, reason, expires_at)
  values (
    report_place.category,
    round(report_place.lat::numeric, 3),
    round(report_place.lng::numeric, 3),
    report_place.reason,
    now() + public.report_lifetime(report_place.category)
  )
  returning id into new_id;

  return new_id;
end;
$$;

revoke execute on function public.report_place(text, double precision, double precision, text)
  from public, anon;
grant execute on function public.report_place(text, double precision, double precision, text)
  to authenticated;

commit;
