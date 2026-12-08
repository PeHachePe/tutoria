-- Step 7.4i2 · The exam mode (D-150): the teacher of a group switches its tutor off and on again,
-- and the student learns which of their groups switched off all of their tutors.
-- Seed: 1.º DAW A of this year (class c...001), with Marta (...002) teaching its group ...001, where
-- Lucía (...011) and Hugo (...012) are. Javier (...003) teaches its English split (...005), with
-- nobody enrolled. The test adds 2.º DAW Z of 2020/21, always closed, with Lucía in Marta's group.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

create function pg_temp.changed_rows(statement text) returns bigint language plpgsql as $$
declare
  changed bigint;
begin
  execute statement;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

insert into school_class (id, name, school_year, created_by) values
  ('c0000000-0000-4000-8000-0000000000f1', '2.º DAW Z', '2020/21', '10000000-0000-4000-8000-000000000002');
insert into class_group (id, class_id, subject_id, teacher_id, exam_mode) values
  ('20000000-0000-4000-8000-0000000000f1', 'c0000000-0000-4000-8000-0000000000f1',
   'b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', true);
insert into class_member (class_id, user_id) values
  ('c0000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000011');
insert into enrollment (group_id, user_id) values
  ('20000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000011');

select is(
  (select exam_mode from class_group where id = '20000000-0000-4000-8000-000000000001'),
  false,
  'a group starts with the tutor on'
);

-- Lucía, before the exam: the group of the closed class does not count
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is_empty(
  $$ select * from my_exam_groups() $$,
  'a group in exam mode of a closed class switches nothing off'
);
select is(
  pg_temp.changed_rows($$ update class_group set exam_mode = true
                          where id = '20000000-0000-4000-8000-000000000001' $$),
  0::bigint,
  'a student cannot switch the exam mode of her group'
);
select throws_ok(
  $$ select * from exam_groups_of('10000000-0000-4000-8000-000000000012') $$,
  '42501', null,
  'nor read the groups in exam mode of somebody else'
);

-- Javier, who teaches another group of the class
select pg_temp.sign_in('10000000-0000-4000-8000-000000000003');
select is(
  pg_temp.changed_rows($$ update class_group set exam_mode = true
                          where id = '20000000-0000-4000-8000-000000000001' $$),
  0::bigint,
  'a teacher cannot switch the exam mode of a group of another teacher'
);

-- Marta
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is(
  pg_temp.changed_rows($$ update class_group set exam_mode = true
                          where id = '20000000-0000-4000-8000-000000000001' $$),
  1::bigint,
  'the teacher of the group switches its exam mode on'
);
select is(
  (select exam_mode from class_overview() where group_id = '20000000-0000-4000-8000-000000000001'),
  true,
  '«Grupos y matrícula» reads which groups are in exam mode'
);
select is_empty(
  $$ select * from my_exam_groups() $$,
  'her own exam mode switches nothing of hers off: she is enrolled in none'
);

-- Lucía, in the exam
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select results_eq(
  $$ select id from my_exam_groups() $$,
  $$ values ('20000000-0000-4000-8000-000000000001'::uuid) $$,
  'a student reads the groups in exam mode of open classes she is in'
);

-- Hugo, in the same group
select pg_temp.sign_in('10000000-0000-4000-8000-000000000012');
select results_eq(
  $$ select id from my_exam_groups() $$,
  $$ values ('20000000-0000-4000-8000-000000000001'::uuid) $$,
  'every student of the group has their tutors off'
);

-- The server, for the tutor
reset role;
select is(
  (select count(*)::integer from exam_groups_of('10000000-0000-4000-8000-000000000013')),
  1,
  'the Edge Function asks the same for any student'
);

select * from finish();
rollback;
