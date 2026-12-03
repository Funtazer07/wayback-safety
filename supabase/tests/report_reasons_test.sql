-- Test for 0030_report_reasons.sql and 0031_report_place_for_old_apps.sql: a place report can have
-- a reason from the list, or none, and an older app that still sends a note keeps working.
--
-- How to run: paste the whole file into the Supabase SQL Editor and click Run, after 0030 and 0031
-- are run.
-- One transaction that ends with ROLLBACK, so the made-up people and reports are gone afterwards.
-- The last result says "ALL CHECKS PASSED"; a failed check stops the run with "FAIL: ...".
--
-- Made-up people: Anna reports around Stratumseind. Sam is another user who sees the map.

begin;

insert into auth.users (id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000300001', 'authenticated', 'authenticated', 'anna.test30@example.com', '{"age_confirmed":"true"}'),
  ('00000000-0000-4000-8000-000000300002', 'authenticated', 'authenticated', 'sam.test30@example.com', '{"age_confirmed":"true"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000300001","role":"authenticated"}', true);

-- ---------- With and without a reason ----------
select public.report_place('unsafe', 51.4385, 5.4791, 'being_followed');
select public.report_place('other', 51.4386, 5.4792, 'unsafe_path');
select public.report_place('unsafe', 51.4387, 5.4793);

-- ---------- A reason that does not belong to the category is refused ----------
do $$ begin
  perform public.report_place('dark_area', 51.44, 5.47, 'harassment');
  raise exception 'FAIL: a dark area was saved with a reason';
exception when check_violation then null;
end $$;

do $$ begin
  perform public.report_place('other', 51.44, 5.47, 'being_followed');
  raise exception 'FAIL: an other hazard was saved with an unsafe reason';
exception when check_violation then null;
end $$;

do $$ begin
  perform public.report_place('unsafe', 51.44, 5.47, 'Anna saw a man in a red coat');
  raise exception 'FAIL: free text was saved as a reason';
exception when check_violation then null;
end $$;

-- ---------- An older app sends a note: the report is saved, the note is not ----------
do $$ begin
  assert (select pg_typeof(public.report_place('dark_area', 51.4390, 5.4796, 'Near the bike shed'::varchar))
          = 'uuid'::regtype),
    'FAIL: a report from an older app with a note is refused';
end $$;

-- ---------- Sam sees the reasons ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000300002","role":"authenticated"}', true);

do $$ begin
  -- created_at = now() picks the reports made in this test, not real reports in the database.
  assert (select array_agg(reason order by reason nulls last) from public.reports where created_at = now())
         = array['being_followed', 'unsafe_path', null, null],
    'FAIL: Sam does not see the reasons as they were saved';
end $$;

reset role;
select 'ALL CHECKS PASSED' as result;

rollback;
