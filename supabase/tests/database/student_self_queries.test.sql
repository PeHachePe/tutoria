-- Step 7.4k4 · What the mascot can tell a student of themselves (D-144, D-147): the name of the
-- teacher of each of their groups and their own turns of the tutor, never anybody else's.
-- Seed users: the admin (...001), Marta, teacher of 1.º DAW A (...002), Lucía (...011) and Hugo
-- (...012), her students, and Raúl, disabled (...050).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

-- What the server counted: two turns of Lucía today and one yesterday, one run, one turn of Hugo
insert into student_request (user_id, kind, received_at) values
  ('10000000-0000-4000-8000-000000000011', 'tutor', now() - interval '2 hours'),
  ('10000000-0000-4000-8000-000000000011', 'tutor', now() - interval '1 minute'),
  ('10000000-0000-4000-8000-000000000011', 'tutor', now() - interval '25 hours'),
  ('10000000-0000-4000-8000-000000000011', 'run', now()),
  ('10000000-0000-4000-8000-000000000012', 'tutor', now()),
  ('10000000-0000-4000-8000-000000000050', 'tutor', now());

-- Lucía
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is(
  (select count(*)::integer from my_tutor_requests()),
  2,
  'a student reads her own turns of the tutor of the last 24 hours, not her runs nor other people''s'
);
select ok(
  exists (select 1 from my_group_teachers() where teacher_name = 'Marta Ibáñez Soler'),
  'a student reads the name of the teacher of her groups'
);
select is(
  (select count(*)::integer from my_group_teachers()
   where group_id not in (select group_id from enrollment where user_id = '10000000-0000-4000-8000-000000000011')),
  0,
  'only of the groups she is enrolled in'
);
select throws_ok(
  $$ select * from student_request $$,
  '42501', null,
  'the table that counts the turns stays closed to her'
);

-- Raúl, disabled
select pg_temp.sign_in('10000000-0000-4000-8000-000000000050');
select is_empty(
  $$ select * from my_tutor_requests() $$,
  'a disabled account reads none of its turns'
);
select is_empty(
  $$ select * from my_group_teachers() $$,
  'nor its teachers'
);

-- Marta, a teacher
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is_empty(
  $$ select * from my_group_teachers() $$,
  'a teacher is no student: nothing'
);

select * from finish();
rollback;
