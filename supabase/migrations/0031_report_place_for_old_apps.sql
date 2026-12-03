-- 0030_report_reasons.sql replaced report_place(..., note) with report_place(..., reason). Phones
-- that still run an older version of the app (the live site before a deploy, or an old copy kept by
-- the service worker) send a note, and that call no longer exists. This brings it back: it saves
-- the report without a reason and throws the note away, so no free text is ever stored.
--
-- Postgres tells functions apart by their parameter types, not their names. The new function takes
-- text, so this one takes varchar: the same kind of value, but a different type.
--
-- Assumption: a month is enough for every phone to load the new app. A later migration can then
-- drop this function.
--
-- Run after 0030_report_reasons.sql.

begin;

create function public.report_place(
  category text,
  lat double precision,
  lng double precision,
  -- No default, so a call without a note always goes to the function in 0030.
  note varchar
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  -- The note is not used on purpose.
  select public.report_place(report_place.category, report_place.lat, report_place.lng);
$$;

revoke execute on function public.report_place(text, double precision, double precision, varchar)
  from public, anon;
grant execute on function public.report_place(text, double precision, double precision, varchar)
  to authenticated;

commit;
