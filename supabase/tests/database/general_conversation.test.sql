-- Step 7.4k2 · The general conversation of the mascot (D-138, D-140): only its student reads it and
-- deletes it, nobody writes it but the server, and it goes with the account. And the preferences of
-- the mascot, which the account now takes.
-- Seed users: the admin (...001), Marta, teacher of 1.º DAW A (...002), Lucía (...011) and Hugo
-- (...012), her students, and Raúl, disabled (...050).
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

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

-- What the server keeps: two turns of Lucía, one of Hugo and one of Raúl
insert into general_interaction (
  user_id, request_id, student_message, transcript, emotion, intensity, prompt_version, model
) values
  ('10000000-0000-4000-8000-000000000011', '70000000-0000-4000-8000-000000000001', '¿Qué me queda?', 'Tres.', 'joy', 2, 'g1', 'test'),
  ('10000000-0000-4000-8000-000000000011', '70000000-0000-4000-8000-000000000002', 'Pon el modo oscuro', 'Hecho.', 'joy', 2, 'g1', 'test'),
  ('10000000-0000-4000-8000-000000000012', '70000000-0000-4000-8000-000000000003', '¿Cómo era un for?', 'Así.', 'joy', 2, 'g1', 'test'),
  ('10000000-0000-4000-8000-000000000050', '70000000-0000-4000-8000-000000000004', 'Hola', 'Hola.', 'joy', 2, 'g1', 'test');

select throws_ok(
  $$ insert into general_interaction (user_id, request_id, student_message, transcript, emotion, intensity, prompt_version, model)
     values ('10000000-0000-4000-8000-000000000012', '70000000-0000-4000-8000-000000000001', 'Otra', 'Otra.', 'joy', 2, 'g1', 'test') $$,
  '23505', null,
  'a request is kept once, so a retry gets the answer kept'
);

-- Lucía
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is(
  (select array_agg(student_message order by created_at, student_message) from general_interaction),
  array['¿Qué me queda?', 'Pon el modo oscuro'],
  'a student reads her own conversation, and only hers'
);
select throws_ok(
  $$ insert into general_interaction (user_id, request_id, student_message, transcript, emotion, intensity, prompt_version, model)
     values ('10000000-0000-4000-8000-000000000011', gen_random_uuid(), 'Dame la solución', 'Toma.', 'joy', 2, 'g1', 'test') $$,
  '42501', null,
  'she cannot write a turn: only the server answers'
);
select throws_ok(
  $$ update general_interaction set transcript = 'Otra cosa' $$,
  '42501', null,
  'nor change one'
);

-- Hugo, her classmate
select pg_temp.sign_in('10000000-0000-4000-8000-000000000012');
select is((select count(*) from general_interaction), 1::bigint, 'a classmate reads only his own');
delete from general_interaction where user_id = '10000000-0000-4000-8000-000000000011';
select pg_temp.as_server();
select is(
  (select count(*) from general_interaction where user_id = '10000000-0000-4000-8000-000000000011'),
  2::bigint,
  'and cannot delete hers'
);

-- Marta, her teacher, and the administration
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is((select count(*) from general_interaction), 0::bigint, 'her teacher does not read it');
select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select is((select count(*) from general_interaction), 0::bigint, 'nor the administration');

-- Raúl, disabled
select pg_temp.sign_in('10000000-0000-4000-8000-000000000050');
select is((select count(*) from general_interaction), 0::bigint, 'a disabled account reads nothing');

-- «Borrar la conversación»: all of it, at once
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select lives_ok(
  $$ delete from general_interaction where user_id = '10000000-0000-4000-8000-000000000011' $$,
  'a student deletes her whole conversation'
);
select pg_temp.as_server();
select is(
  (select array_agg(user_id::text order by user_id) from general_interaction),
  array['10000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000050'],
  'and only hers goes'
);

-- The conversation goes with the account
delete from auth.users where id = '10000000-0000-4000-8000-000000000050';
select is(
  (select count(*) from general_interaction where user_id = '10000000-0000-4000-8000-000000000050'),
  0::bigint,
  'a deleted account takes its conversation with it'
);

-- The preferences of the mascot, in the account
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select lives_ok(
  $$ insert into user_preferences (user_id, preferences) values
     ('10000000-0000-4000-8000-000000000011', '{"mascotEverywhere": false, "mascotWelcomeSeen": true, "mascotHistory": false}')
     on conflict (user_id) do update set user_id = excluded.user_id, preferences = excluded.preferences $$,
  'the account keeps whether the mascot shows, its welcome and whether its conversation is kept'
);
select throws_ok(
  $$ insert into user_preferences (user_id, preferences) values
     ('10000000-0000-4000-8000-000000000011', '{"mascotHistory": 1}')
     on conflict (user_id) do update set user_id = excluded.user_id, preferences = excluded.preferences $$,
  '23514', null,
  'with a yes or a no'
);
select throws_ok(
  $$ insert into user_preferences (user_id, preferences) values
     ('10000000-0000-4000-8000-000000000011', '{"mascotSecret": true}')
     on conflict (user_id) do update set user_id = excluded.user_id, preferences = excluded.preferences $$,
  '23514', null,
  'and still nothing it does not know'
);

select * from finish();
rollback;
