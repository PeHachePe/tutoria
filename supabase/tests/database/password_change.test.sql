-- Step 7.4i3 · The password the administration gave is changed before anything else (D-151): until
-- then the row level security lets its owner read nothing but their own profile, and changing it in
-- Auth clears the mark. Seed: Lucía (...011), a student of Marta (...002) in 1.º DAW A, with her
-- attempts; the administration (...001). The test gives Lucía one row in each table of her own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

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

-- The rows of Lucía each table holds, as the signed-in user reads them.
create function pg_temp.own_rows() returns table (table_name text, total bigint) language plpgsql as $$
declare
  lucia constant uuid := '10000000-0000-4000-8000-000000000011';
  source record;
begin
  for source in
    select * from (values
      ('attempt', 'user_id'), ('enrollment', 'user_id'), ('class_member', 'user_id'),
      ('user_preferences', 'user_id'), ('user_guide_state', 'user_id'),
      ('general_interaction', 'user_id'), ('data_deletion_request', 'user_id'),
      ('tutor_report', 'user_id')
    ) as t (name, owner)
  loop
    table_name := source.name;
    execute format('select count(*) from public.%I where %I = $1', source.name, source.owner)
      into total using lucia;
    return next;
  end loop;
  table_name := 'class_group';
  select count(*) into total from public.class_group;
  return next;
end;
$$;

insert into user_preferences (user_id) values ('10000000-0000-4000-8000-000000000011');
insert into user_guide_state (user_id) values ('10000000-0000-4000-8000-000000000011');
insert into data_deletion_request (user_id) values ('10000000-0000-4000-8000-000000000011');
insert into general_interaction (
  user_id, request_id, student_message, transcript, emotion, intensity, prompt_version, model
) values (
  '10000000-0000-4000-8000-000000000011', gen_random_uuid(), '¿Qué me queda?', 'Te quedan tres.',
  'joy', 2, 'g1', 'test'
);
insert into tutor_report (user_id, conversation, turns, language, app_version, browser) values (
  '10000000-0000-4000-8000-000000000011', 'general', '[{"answer": "Tres."}]', 'es', '0.9.0', 'Firefox'
);

-- The mark ------------------------------------------------------------------------------------------

select results_eq(
  'select id from app_user where must_change_password',
  $$values ('10000000-0000-4000-8000-000000000053'::uuid)$$,
  'only the first sign-in account of the seed still has the password it was given'
);

select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is(
  (select count(*) from pg_temp.own_rows() where total = 0),
  0::bigint,
  'with her own password, Lucía reads her rows in every table'
);
select throws_ok(
  $$ update app_user set must_change_password = false
     where id = '10000000-0000-4000-8000-000000000011' $$,
  '42501', null,
  'nobody clears the mark by hand: the column is not theirs to change'
);
reset role;

-- The administration gives her a password (admin-users)
update app_user set must_change_password = true where id = '10000000-0000-4000-8000-000000000011';

-- Until she changes it -------------------------------------------------------------------------------

select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is(current_app_role(), null::user_role, 'until she changes it, her session has no role');
select results_eq(
  $$ select id, must_change_password from app_user $$,
  $$ values ('10000000-0000-4000-8000-000000000011'::uuid, true) $$,
  'she reads her own profile, to know where to go, and nobody else'
);
select is(
  (select string_agg(table_name, ', ' order by table_name) from pg_temp.own_rows() where total > 0),
  null::text,
  'she reads none of her rows in any other table'
);
select is(
  pg_temp.changed_rows($$ update app_user set privacy_notice_seen_at = now()
                          where id = '10000000-0000-4000-8000-000000000011' $$),
  0::bigint,
  'she cannot record that she saw the notice on the data yet'
);
select throws_ok(
  $$ insert into user_preferences (user_id) values ('10000000-0000-4000-8000-000000000011')
     on conflict (user_id) do update set preferences = excluded.preferences $$,
  '42501', null,
  'nor save her preferences'
);
select is(request_data_deletion(), null::timestamptz, 'nor ask for the deletion of her data');
select is_empty($$ select * from my_group_teachers() $$, 'nor read the teachers of her groups');
select is_empty($$ select * from my_tutor_requests() $$, 'nor her questions to the tutor');
select is_empty($$ select * from my_exam_groups() $$, 'nor her groups in exam mode');
select throws_ok(
  $$ select report_tutor_problem('general', '[]', 'es', '0.9.0', 'Firefox') $$,
  '42501', null,
  'nor report a problem with the tutor'
);
reset role;

-- Her teacher still sees her: the mark closes only what she does
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is(
  (select count(*) from attempt where user_id = '10000000-0000-4000-8000-000000000011') > 0,
  true,
  'her teacher still reads her attempts'
);
reset role;

-- The same for the staff
update app_user set must_change_password = true
where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is(
  (select count(*) from attempt),
  0::bigint,
  'a teacher who has to change it reads none of the attempts of her students'
);
reset role;
select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select results_eq(
  $$ select id from app_user $$,
  $$ values ('10000000-0000-4000-8000-000000000001'::uuid) $$,
  'nor does the administration read any account but its own'
);
reset role;
select throws_ok(
  $$ select claim_staff_request('10000000-0000-4000-8000-000000000002', 'translate', 10) $$,
  'P0003', null,
  'nor may a teacher who has to change it ask the model for a translation or a preview'
);

-- Changing it in Auth -------------------------------------------------------------------------------

update auth.users set last_sign_in_at = now()
where id = '10000000-0000-4000-8000-000000000011';
select is(
  (select must_change_password from app_user where id = '10000000-0000-4000-8000-000000000011'),
  true,
  'signing in, or anything else Auth writes, keeps the mark'
);

update auth.users
set encrypted_password = extensions.crypt('mi-clave-nueva', extensions.gen_salt('bf'))
where id = '10000000-0000-4000-8000-000000000011';
select is(
  (select must_change_password from app_user where id = '10000000-0000-4000-8000-000000000011'),
  false,
  'changing the password in Auth clears the mark'
);
select is(
  (select must_change_password from app_user where id = '10000000-0000-4000-8000-000000000002'),
  true,
  'only that of its own account'
);

select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is(current_app_role(), 'student'::user_role, 'then her session has its role again');
select is(
  (select count(*) from pg_temp.own_rows() where total = 0),
  0::bigint,
  'and she reads her rows again'
);
select isnt(request_data_deletion(), null::timestamptz, 'and does what she could do before');
reset role;

-- A disabled account stays closed whatever its mark (2.1)
update app_user set status = 'disabled' where id = '10000000-0000-4000-8000-000000000011';
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is_empty($$ select id from app_user $$, 'a disabled account reads not even itself');
reset role;

select * from finish();
rollback;
