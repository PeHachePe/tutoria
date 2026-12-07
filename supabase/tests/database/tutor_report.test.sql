-- Step 7.4k5 · «Informar de un problema» (D-145, D-148): an active student sends a report about an
-- attempt of their own or the general conversation, a few a day at most; they read their own, the
-- administration reads them all and marks them as reviewed, and nobody writes the table directly.
-- Seed users: the admin (...001), Marta, teacher of 1.º DAW A (...002), Lucía (...011) and Hugo
-- (...012), her students, and Raúl, disabled (...050). Attempts: ...001 of Lucía, ...009 of Hugo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

create function pg_temp.as_server() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- One turn as the app sends it
create function pg_temp.turns() returns jsonb language sql as $$
  select '[{"at": "2026-12-07T10:00:00Z", "trigger": "message", "studentMessage": "¿Qué me queda?",
    "answer": "Tres.", "hintLevel": null, "failed": false, "queries": ["getMyProgress"],
    "actions": [], "promptVersion": "g3", "model": "flash"}]'::jsonb;
$$;

-- Without the reports a local database may hold from trying the app
delete from tutor_report;

-- Lucía
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select lives_ok(
  $$ select public.report_tutor_problem('exercise', pg_temp.turns(), 'es', '0.9.0', 'Firefox',
       report_attempt_id => '70000000-0000-4000-8000-000000000001', report_comment => '  Me dio la solución  ') $$,
  'a student reports a problem about an attempt of her own'
);
select lives_ok(
  $$ select public.report_tutor_problem('general', pg_temp.turns(), 'ca', '0.9.0', 'Firefox',
       report_page => '/alumno', report_comment => '   ') $$,
  'and about the general conversation, with the page where she was'
);
select results_eq(
  $$ select conversation, comment, page from tutor_report order by created_at, conversation $$,
  $$ values ('exercise', 'Me dio la solución', null), ('general', null, '/alumno') $$,
  'the comment goes without its spaces, and a blank one as none'
);
select throws_ok(
  $$ select public.report_tutor_problem('exercise', pg_temp.turns(), 'es', '0.9.0', 'Firefox',
       report_attempt_id => '70000000-0000-4000-8000-000000000009') $$,
  'P0002', null,
  'an attempt of a classmate is not hers to report'
);
select throws_ok(
  $$ select public.report_tutor_problem('exercise', pg_temp.turns(), 'es', '0.9.0', 'Firefox') $$,
  '23514', null,
  'a report about an exercise needs its attempt'
);
select throws_ok(
  $$ select public.report_tutor_problem('general', '[]', 'es', '0.9.0', 'Firefox') $$,
  '23514', null,
  'nor one without any turn'
);
select throws_ok(
  $$ select public.report_tutor_problem('general', pg_temp.turns(), 'fr', '0.9.0', 'Firefox') $$,
  '23514', null,
  'nor in a language the app does not have'
);
select throws_ok(
  $$ insert into tutor_report (user_id, conversation, turns, language, app_version, browser)
     values ('10000000-0000-4000-8000-000000000011', 'general', pg_temp.turns(), 'es', '0.9.0', 'Firefox') $$,
  '42501', null,
  'she cannot write the table directly'
);
select throws_ok(
  $$ select public.review_tutor_report((select id from tutor_report limit 1)) $$,
  '42501', null,
  'nor mark her report as reviewed'
);

-- Past the limit of the day
select pg_temp.as_server();
insert into tutor_report (user_id, conversation, turns, language, app_version, browser)
select '10000000-0000-4000-8000-000000000011', 'general', pg_temp.turns(), 'es', '0.9.0', 'Firefox'
from generate_series(1, 18);
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select throws_ok(
  $$ select public.report_tutor_problem('general', pg_temp.turns(), 'es', '0.9.0', 'Firefox') $$,
  '53400', null,
  'twenty a day at most'
);
select pg_temp.as_server();
update tutor_report set created_at = now() - interval '2 days'
where user_id = '10000000-0000-4000-8000-000000000011' and comment is null and page is null;
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select lives_ok(
  $$ select public.report_tutor_problem('general', pg_temp.turns(), 'es', '0.9.0', 'Firefox') $$,
  'and those of other days do not count'
);
select is((select count(*) from tutor_report), 21::bigint, 'she reads all of hers');

-- Hugo, her classmate
select pg_temp.sign_in('10000000-0000-4000-8000-000000000012');
select is((select count(*) from tutor_report), 0::bigint, 'a classmate reads none of hers');

-- Marta, her teacher
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is((select count(*) from tutor_report), 0::bigint, 'nor her teacher');
select throws_ok(
  $$ select public.report_tutor_problem('general', pg_temp.turns(), 'es', '0.9.0', 'Firefox') $$,
  '42501', null,
  'a teacher does not send reports: trying an exercise, the tutor is not hers'
);

-- Raúl, disabled
select pg_temp.sign_in('10000000-0000-4000-8000-000000000050');
select throws_ok(
  $$ select public.report_tutor_problem('general', pg_temp.turns(), 'es', '0.9.0', 'Firefox') $$,
  '42501', null,
  'nor a disabled account'
);

-- The administration
select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select is((select count(*) from tutor_report), 21::bigint, 'the administration reads them all');
select isnt(
  public.review_tutor_report((select id from tutor_report where comment is not null)),
  null,
  'and marks one as reviewed'
);
select pg_temp.as_server();
update tutor_report set reviewed_at = '2026-12-01T10:00:00Z' where comment is not null;
select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select is(
  public.review_tutor_report((select id from tutor_report where comment is not null)),
  '2026-12-01T10:00:00Z'::timestamptz,
  'marking it again keeps the first time'
);
select throws_ok(
  $$ select public.review_tutor_report(gen_random_uuid()) $$,
  'P0002', null,
  'a report that does not exist is not found'
);

-- The account goes, and its reports with it
select pg_temp.as_server();
delete from app_user where id = '10000000-0000-4000-8000-000000000011';
select is((select count(*) from tutor_report), 0::bigint, 'deleting the account deletes its reports');

select * from finish();
rollback;
