-- Step 7.4i1 · How each question reached the tutor: typed in the field, dictated into it, said in
-- the voice call or written by the app from a shortcut («Pregúntale al tutor»). Until now the
-- server could not tell a question said from one written (D-066), and how much the voice is used is
-- a datum for the teacher and for the evaluation of the project.
create type public.tutor_channel as enum ('typed', 'dictated', 'call', 'shortcut');

-- Only questions have one; hints, interventions and the questions recorded before this step, none.
alter table public.tutor_interaction add column channel public.tutor_channel;

alter table public.tutor_interaction
add constraint tutor_interaction_channel_of_question check (channel is null or trigger = 'question');

drop function public.record_tutor_interaction(
  uuid, uuid, public.tutor_trigger, smallint, text, text, public.emotion, smallint, boolean, text,
  text, boolean, smallint, jsonb, text, timestamptz
);

-- The answer and its process event (`hint_requested` or `proactive_intervention`), all or nothing.
-- An intervention the model chose not to make keeps only its event, and returns null.
create function public.record_tutor_interaction(
  target_attempt_id uuid,
  target_request_id uuid,
  asked_trigger public.tutor_trigger,
  answer_hint_level smallint,
  asked_message text,
  answer_transcript text,
  answer_emotion public.emotion,
  answer_intensity smallint,
  answer_elusion boolean,
  answer_prompt_version text,
  answer_model text,
  answer_silent boolean,
  answer_rejected smallint default 0,
  answer_actions jsonb default '[]'::jsonb,
  answer_reason text default null,
  asked_at timestamptz default null,
  asked_channel public.tutor_channel default null
)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  current_status public.attempt_status;
  interaction_id uuid;
  -- Never later than now; without it, now (`least` skips the null)
  event_at constant timestamptz := least(asked_at, now());
begin
  if answer_silent and asked_trigger <> 'proactive' then
    raise exception 'Only an intervention of the tutor may keep quiet' using errcode = 'P0001';
  end if;
  if (asked_trigger = 'proactive') <> (answer_reason is not null) then
    raise exception 'Only an intervention of the tutor has a reason, and it needs one'
      using errcode = '22023';
  end if;
  if answer_reason not in ('failures', 'idle', 'achievement') then
    raise exception 'Unknown reason of an intervention: %', answer_reason using errcode = '22023';
  end if;
  if asked_channel is not null and asked_trigger <> 'question' then
    raise exception 'Only a question has a channel' using errcode = '22023';
  end if;

  select status into current_status from public.attempt where id = target_attempt_id for update;
  if current_status is null then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;
  if current_status = 'submitted' then
    raise exception 'A submitted attempt gets no more help' using errcode = 'P0001';
  end if;

  if not answer_silent then
    insert into public.tutor_interaction (
      attempt_id, request_id, trigger, hint_level, student_message, transcript, emotion, intensity,
      elusion, prompt_version, model, rejected_answers, actions, channel
    )
    values (
      target_attempt_id, target_request_id, asked_trigger, answer_hint_level, asked_message,
      answer_transcript, answer_emotion, answer_intensity, answer_elusion, answer_prompt_version,
      answer_model, answer_rejected, answer_actions, asked_channel
    )
    returning id into interaction_id;
  end if;

  if asked_trigger = 'hint' then
    insert into public.process_event (attempt_id, type, timestamp, detail)
    values (target_attempt_id, 'hint_requested', event_at, jsonb_build_object('level', answer_hint_level));
  elsif asked_trigger = 'proactive' then
    insert into public.process_event (attempt_id, type, timestamp, detail)
    values (
      target_attempt_id, 'proactive_intervention', event_at,
      jsonb_build_object('silent', answer_silent, 'reason', answer_reason)
    );
  end if;

  return interaction_id;
end;
$$;

revoke execute on function public.record_tutor_interaction(
  uuid, uuid, public.tutor_trigger, smallint, text, text, public.emotion, smallint, boolean, text,
  text, boolean, smallint, jsonb, text, timestamptz, public.tutor_channel
) from public, anon, authenticated;
grant execute on function public.record_tutor_interaction(
  uuid, uuid, public.tutor_trigger, smallint, text, text, public.emotion, smallint, boolean, text,
  text, boolean, smallint, jsonb, text, timestamptz, public.tutor_channel
) to service_role;
