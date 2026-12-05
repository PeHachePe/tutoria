-- Step 2.4 · What the Edge Function `tutor` keeps of each answer. Seed: Hugo (...012) has exercise 4
-- with tests failed (attempt ...012); Lucía (...011) has exercise 8 passed (attempt ...008).
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

set local role service_role;

-- A hint keeps its answer and its event
select isnt(
  record_tutor_interaction('70000000-0000-4000-8000-000000000012',
    'a0000000-0000-4000-8000-000000000001', 'hint', 2::smallint, null, '¿Qué pasa con el primero?',
    'encouragement', 2::smallint, false, 'v1', 'gemini-test', false),
  null,
  'a hint returns the id of its answer'
);
select ok(
  (select trigger = 'hint' and hint_level = 2 and prompt_version = 'v1' and model = 'gemini-test'
   from tutor_interaction where request_id = 'a0000000-0000-4000-8000-000000000001'),
  'the answer keeps its level, its prompt version and its model'
);
select is(
  (select rejected_answers from tutor_interaction
   where request_id = 'a0000000-0000-4000-8000-000000000001'),
  0::smallint,
  'an answer the validator took at once has no rejected answers'
);
select is(
  (select detail from process_event
   where attempt_id = '70000000-0000-4000-8000-000000000012' and type = 'hint_requested'
   order by received_at desc, timestamp desc limit 1),
  '{"level": 2}'::jsonb,
  'a hint records its event with its level'
);

-- A question keeps only its answer
select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
  'a0000000-0000-4000-8000-000000000002', 'question', 2::smallint, '¿Y ahora?', 'Mira el bucle.',
  'joy', 1::smallint, false, 'v1', 'gemini-test', false);
select ok(
  (select student_message = '¿Y ahora?' from tutor_interaction
   where request_id = 'a0000000-0000-4000-8000-000000000002'),
  'a question keeps what the student asked'
);
select ok(
  (select channel is null from tutor_interaction
   where request_id = 'a0000000-0000-4000-8000-000000000002'),
  'a question asked without a channel, from a page loaded before 7.4i1, keeps none'
);

-- How a question arrived (7.4i1): kept with it, and only a question has one
select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
  'a0000000-0000-4000-8000-000000000091', 'question', 2::smallint, 'Dime', 'Mira el bucle.',
  'joy', 1::smallint, false, 'v1', 'gemini-test', false, asked_channel => 'dictated');
select is(
  (select channel from tutor_interaction
   where request_id = 'a0000000-0000-4000-8000-000000000091'),
  'dictated'::tutor_channel,
  'a question keeps how it arrived'
);
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-000000000092', 'hint', 2::smallint, null, 'x', 'joy', 1::smallint,
       false, 'v1', 'm', false, asked_channel => 'typed') $$,
  '22023', 'Only a question has a channel',
  'only a question has a channel'
);
select throws_ok(
  $$ update tutor_interaction set channel = 'typed'
     where request_id = 'a0000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'the table keeps a channel off anything but a question'
);

-- The validator turned down both answers of the model: the student got the default (2.5)
select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
  'a0000000-0000-4000-8000-000000000008', 'question', 2::smallint, 'Dámela', '¡Vas bien!',
  'encouragement', 1::smallint, true, 'v2', 'gemini-test', false, 2::smallint);
select ok(
  (select rejected_answers = 2 and elusion from tutor_interaction
   where request_id = 'a0000000-0000-4000-8000-000000000008'),
  'the answer keeps how many answers of the model were turned down'
);

-- What the tutor did with its tools (2.5e): none by default, and the actions it took
select is(
  (select actions from tutor_interaction
   where request_id = 'a0000000-0000-4000-8000-000000000002'),
  '[]'::jsonb,
  'an answer without actions keeps an empty list'
);
select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
  'a0000000-0000-4000-8000-000000000009', 'question', 1::smallint, 'Ponme el siguiente',
  'Te dejo el botón.', 'joy', 2::smallint, false, 'v4', 'gemini-test', false, 0::smallint,
  '[{"name": "openExercise", "arguments": {"exercise": "next"}}]'::jsonb);
select is(
  (select actions -> 0 ->> 'name' from tutor_interaction
   where request_id = 'a0000000-0000-4000-8000-000000000009'),
  'openExercise',
  'the answer keeps the actions of the tutor'
);
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-00000000000a', 'question', 1::smallint, 'x', 'y', 'joy',
       1::smallint, false, 'v4', 'm', false, 0::smallint, '{}'::jsonb) $$,
  '23514', null,
  'the actions are a list'
);

-- The same request twice is one answer
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-000000000002', 'question', 2::smallint, '¿Y ahora?', 'Otra vez.',
       'joy', 1::smallint, false, 'v1', 'gemini-test', false) $$,
  '23505', null,
  'a request is answered once'
);

-- An intervention the model chose not to make keeps only its event, with its reason (6.2c)
select is(
  record_tutor_interaction('70000000-0000-4000-8000-000000000012',
    'a0000000-0000-4000-8000-000000000003', 'proactive', 2::smallint, null, '', 'encouragement',
    1::smallint, false, 'v1', 'gemini-test', true, answer_reason => 'idle'),
  null,
  'a silent intervention has no answer'
);
select is(
  (select detail from process_event
   where attempt_id = '70000000-0000-4000-8000-000000000012' and type = 'proactive_intervention'
   order by received_at desc, timestamp desc limit 1),
  '{"silent": true, "reason": "idle"}'::jsonb,
  'a silent intervention records its event with its reason'
);

-- An intervention the model made keeps its answer, and its event the reason (6.2c)
select isnt(
  record_tutor_interaction('70000000-0000-4000-8000-000000000012',
    'a0000000-0000-4000-8000-00000000000b', 'proactive', 2::smallint, null,
    '¡Esa prueba se te resistía!', 'celebration', 3::smallint, false, 'v7', 'gemini-test', false,
    answer_reason => 'achievement'),
  null,
  'an intervention the tutor made returns the id of its answer'
);
-- In a transaction every event arrives at the same time: they are told apart by their detail
select ok(
  exists (select from process_event
          where attempt_id = '70000000-0000-4000-8000-000000000012'
            and type = 'proactive_intervention'
            and detail = '{"silent": false, "reason": "achievement"}'::jsonb),
  'an intervention records its reason'
);
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-00000000000c', 'proactive', 1::smallint, null, '', 'joy',
       1::smallint, false, 'v7', 'm', true) $$,
  '22023', null,
  'an intervention needs a reason'
);
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-00000000000d', 'hint', 1::smallint, null, 'x', 'joy',
       1::smallint, false, 'v7', 'm', false, answer_reason => 'failures') $$,
  '22023', null,
  'only an intervention has a reason'
);
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-00000000000e', 'proactive', 1::smallint, null, '', 'joy',
       1::smallint, false, 'v7', 'm', true, answer_reason => 'boredom') $$,
  '22023', null,
  'an unknown reason is turned down'
);

-- The events take the time the request arrived, never a later one (D-090)
select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
  'a0000000-0000-4000-8000-00000000000f', 'hint', 1::smallint, null, 'Mira el total.', 'joy',
  1::smallint, false, 'v7', 'gemini-test', false, asked_at => now() - interval '20 seconds');
select ok(
  exists (select from process_event
          where attempt_id = '70000000-0000-4000-8000-000000000012' and type = 'hint_requested'
            and timestamp = now() - interval '20 seconds'),
  'the event of a request takes the time it arrived'
);
select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
  'a0000000-0000-4000-8000-000000000010', 'proactive', 1::smallint, null, '', 'joy',
  1::smallint, false, 'v7', 'gemini-test', true, answer_reason => 'failures',
  asked_at => now() + interval '1 hour');
select ok(
  (select bool_and(timestamp = now()) from process_event
   where attempt_id = '70000000-0000-4000-8000-000000000012' and type = 'proactive_intervention'
     and received_at = now()),
  'an event is never later than now'
);
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-000000000004', 'hint', 1::smallint, null, '', 'joy', 1::smallint,
       false, 'v1', 'm', true) $$,
  'P0001', null,
  'only an intervention may keep quiet'
);

select throws_ok(
  $$ select record_tutor_interaction('00000000-0000-4000-8000-000000000000',
       'a0000000-0000-4000-8000-000000000005', 'hint', 1::smallint, null, 'x', 'joy', 1::smallint,
       false, 'v1', 'm', false) $$,
  'P0002', null,
  'an attempt that does not exist is not found'
);

-- A submitted attempt gets no more help
reset role;
update attempt set status = 'submitted', final_code = current_code, finished_at = now()
where id = '70000000-0000-4000-8000-000000000008';
set local role service_role;
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000008',
       'a0000000-0000-4000-8000-000000000006', 'hint', 1::smallint, null, 'x', 'joy', 1::smallint,
       false, 'v1', 'm', false) $$,
  'P0001', null,
  'a submitted attempt gets no more help'
);

-- Only the server records answers
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "10000000-0000-4000-8000-000000000012", "role": "authenticated"}', true);
select throws_ok(
  $$ select record_tutor_interaction('70000000-0000-4000-8000-000000000012',
       'a0000000-0000-4000-8000-000000000007', 'question', 1::smallint, 'x', 'La solución es…',
       'joy', 1::smallint, false, 'v1', 'm', false) $$,
  '42501', null,
  'a student cannot write the answers of the tutor'
);

select * from finish();
rollback;
