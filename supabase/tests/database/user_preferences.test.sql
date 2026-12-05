-- Step 7.4h2 · The preferences of a user in their account (D-127): only its owner reads and writes
-- them, and their shape and size are limited.
-- Seed users: the admin (...001), Marta, teacher of 1.º DAW A (...002), Lucía, her student (...011),
-- and Raúl, disabled (...050).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

-- Lucía
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');

select is((select count(*) from user_preferences), 0::bigint, 'nobody has saved preferences in the seed');
select lives_ok(
  $$ insert into user_preferences (user_id, preferences) values
     ('10000000-0000-4000-8000-000000000011', '{"locale": "ca", "themeMode": "dark", "voice": true}')
     on conflict (user_id) do update set user_id = excluded.user_id, preferences = excluded.preferences $$,
  'a user saves their own preferences'
);
select lives_ok(
  $$ insert into user_preferences (user_id, preferences) values
     ('10000000-0000-4000-8000-000000000011', '{"locale": "ca", "palette": "blue"}')
     on conflict (user_id) do update set user_id = excluded.user_id, preferences = excluded.preferences $$,
  'and saves them again whole, as the app does'
);
select is(
  (select preferences from user_preferences),
  '{"locale": "ca", "palette": "blue"}'::jsonb,
  'a user reads their own preferences'
);
select throws_ok(
  $$ insert into user_preferences (user_id, preferences) values ('10000000-0000-4000-8000-000000000012', '{}') $$,
  '42501', null,
  'a user cannot save the preferences of another'
);
select throws_ok(
  $$ update user_preferences set user_id = '10000000-0000-4000-8000-000000000012' $$,
  '42501', null,
  'nor give theirs to another'
);
select throws_ok(
  $$ update user_preferences set preferences = '{"welcome": 1}' $$,
  '23514', null,
  'only the keys of the preferences'
);
select throws_ok(
  $$ update user_preferences set preferences = '{"voice": 1}' $$,
  '23514', null,
  'each a text or a yes or no'
);
select throws_ok(
  $$ update user_preferences set preferences = '[]' $$,
  '23514', null,
  'all in one object'
);
select throws_ok(
  format(
    $$ update user_preferences set preferences = '{"tutorVoice": "%s"}' $$,
    repeat('x', 3000)
  ),
  '23514', null,
  'and small'
);
select throws_ok(
  $$ update user_preferences set updated_at = '2000-01-01' $$,
  '42501', null,
  'the time of the last change is the server''s'
);

-- Marta, Lucía's teacher, and the administration
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is((select count(*) from user_preferences), 0::bigint, 'a teacher does not read the preferences of their students');

select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select is((select count(*) from user_preferences), 0::bigint, 'nor does the administration');

-- Raúl, disabled
select pg_temp.sign_in('10000000-0000-4000-8000-000000000050');
select throws_ok(
  $$ insert into user_preferences (user_id, preferences) values ('10000000-0000-4000-8000-000000000050', '{}') $$,
  '42501', null,
  'a disabled user saves nothing'
);

select * from finish();
rollback;
