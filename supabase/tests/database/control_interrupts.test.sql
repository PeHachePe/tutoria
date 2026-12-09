-- Step 7.4m · «Interrumpir al tutor con la tecla Control» (D-155): the account keeps it with the
-- other preferences, which take only texts and yeses or noes. Seed user: Lucía (...011), a student.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select set_config('role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  json_build_object('sub', '10000000-0000-4000-8000-000000000011', 'role', 'authenticated')::text,
  true
);

select lives_ok(
  $$ insert into user_preferences (user_id, preferences) values
     ('10000000-0000-4000-8000-000000000011', '{"controlInterrupts": false, "interruptBySpeaking": true, "voice": true}')
     on conflict (user_id) do update set user_id = excluded.user_id, preferences = excluded.preferences $$,
  'the account keeps whether Control alone interrupts the tutor'
);
select is(
  (select preferences -> 'controlInterrupts' from user_preferences
   where user_id = '10000000-0000-4000-8000-000000000011'),
  'false'::jsonb,
  'as it was saved'
);
select throws_ok(
  $$ insert into user_preferences (user_id, preferences) values
     ('10000000-0000-4000-8000-000000000011', '{"controlInterrupts": 1}')
     on conflict (user_id) do update set user_id = excluded.user_id, preferences = excluded.preferences $$,
  '23514', null,
  'and never with a number, as the other preferences'
);

select * from finish();
rollback;
