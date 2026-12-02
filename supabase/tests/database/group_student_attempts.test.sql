-- Step 7.4d · The history rebuilt (ficha 09, D-118): `group_student_attempts` gives, of each student
-- enrolled now, the attempt that counts of each assignment they started, as `groupHistoryOf()` of
-- the mock data, with the figures of its test. Seed: Marta (...002) teaches 1.º DAW A (group ...001),
-- with 24 students and 179 attempts that count. Lucía (...011) has eight, and a practice attempt
-- (...203) after the first one (...001). Javier (...003) teaches another group; the administration
-- is ...001.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');

select is(
  (select count(*)::integer from group_student_attempts('20000000-0000-4000-8000-000000000001')),
  24,
  'a row per student enrolled now'
);
select is(
  (select sum(cardinality(s.attempt_ids))::integer
   from group_student_attempts('20000000-0000-4000-8000-000000000001') s),
  179,
  'with the attempts that count of the group, as many as `group_work_stats` counts'
);
select is(
  (select array_to_string(s.statuses, ',')
   from group_student_attempts('20000000-0000-4000-8000-000000000001') s
   where s.student_name = 'Daniel Mendoza Rojas'),
  'submitted,submitted,passed,tests_failed,in_progress',
  'each with its status, in the order of its assignment'
);
select ok(
  (select '70000000-0000-4000-8000-000000000001' = any(s.attempt_ids)
     and not '70000000-0000-4000-8000-000000000203' = any(s.attempt_ids)
   from group_student_attempts('20000000-0000-4000-8000-000000000001') s
   where s.student_id = '10000000-0000-4000-8000-000000000011'),
  'the first submitted counts, not the practice after it'
);
select results_eq(
  $$ select min(x.started_at), max(x.updated_at)
     from group_student_attempts('20000000-0000-4000-8000-000000000001') s,
       unnest(s.started_ats, s.updated_ats) as x(started_at, updated_at) $$,
  $$ values ('2026-10-06 08:05:00+00'::timestamptz, '2026-11-03 08:09:00+00'::timestamptz) $$,
  'with when each was opened and last changed'
);

-- A student without attempts has a row with empty arrays.
reset role;
insert into enrollment (group_id, user_id)
select '20000000-0000-4000-8000-000000000001', e.user_id
from enrollment e
where e.group_id <> '20000000-0000-4000-8000-000000000001'
  and e.user_id not in (
    select user_id from enrollment where group_id = '20000000-0000-4000-8000-000000000001'
  )
limit 1;
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is(
  (select count(*)::integer from group_student_attempts('20000000-0000-4000-8000-000000000001') s
   where s.attempt_ids = '{}' and s.statuses = '{}' and s.started_ats = '{}'),
  1,
  'a student who started nothing has a row with nothing in it'
);

-- Who reads them
select pg_temp.sign_in('10000000-0000-4000-8000-000000000003');
select throws_ok(
  $$ select group_student_attempts('20000000-0000-4000-8000-000000000001') $$,
  'P0002', null,
  'another teacher does not read the attempts of the group'
);
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select throws_ok(
  $$ select group_student_attempts('20000000-0000-4000-8000-000000000001') $$,
  'P0002', null,
  'nor does a student'
);
select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select isnt_empty(
  $$ select 1 from group_student_attempts('20000000-0000-4000-8000-000000000001') $$,
  'the administration reads those of any group'
);
reset role;
set local role anon;
select throws_ok(
  $$ select group_student_attempts('20000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'without signing in, nobody runs it'
);
reset role;

-- Who leaves the group stops counting.
delete from enrollment
where group_id = '20000000-0000-4000-8000-000000000001'
  and user_id = '10000000-0000-4000-8000-000000000011';
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is(
  (select count(*)::integer from group_student_attempts('20000000-0000-4000-8000-000000000001') s
   where s.student_id = '10000000-0000-4000-8000-000000000011'),
  0,
  'a student who leaves the group stops counting'
);
reset role;

select * from finish();
rollback;
