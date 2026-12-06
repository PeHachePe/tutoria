-- Step 7.4k2 · The general conversation of the mascot (7.4k, D-138, D-140): what a student asks the
-- tutor outside any exercise, and what it answers. One conversation for each student, without an
-- attempt, which only its student reads: not their teachers, not the administration of the app.
--
-- A table of its own, not `tutor_interaction`: that one belongs to an attempt, and its policies let
-- the teachers of the group read it.
create table public.general_interaction (
  id uuid primary key default gen_random_uuid(),
  -- Gone with the account, like the rest of the data of the student.
  user_id uuid not null references public.app_user (id) on delete cascade,
  -- The id of the turn, chosen by the app: a retry gets the answer kept (D-043).
  request_id uuid not null unique,
  student_message text not null,
  channel public.tutor_channel,
  transcript text not null,
  emotion public.emotion not null,
  intensity smallint not null check (intensity between 1 and 3),
  -- The student tried to get the code of an exercise.
  elusion boolean not null default false,
  -- What the tutor did with the tools of the area (2.5e).
  actions jsonb not null default '[]'::jsonb,
  prompt_version text not null,
  model text not null,
  -- Answers of the model the validator turned down before this one (D-044).
  rejected_answers smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint general_interaction_actions_list check (jsonb_typeof(actions) = 'array'),
  constraint general_interaction_rejected_answers_range check (rejected_answers between 0 and 2)
);

create index general_interaction_user_id_idx on public.general_interaction (user_id, created_at);

-- Written only by the Edge Function `tutor` (`service_role`). The student reads it and deletes it
-- whole with «Borrar la conversación» (D-140).
grant select, delete on public.general_interaction to authenticated;

alter table public.general_interaction enable row level security;

create policy "Students read their own general conversation"
on public.general_interaction for select to authenticated
using (user_id = (select auth.uid()) and public.current_app_role() is not null);

create policy "Students delete their own general conversation"
on public.general_interaction for delete to authenticated
using (user_id = (select auth.uid()) and public.current_app_role() is not null);

-- The preferences of the mascot (7.4k): shown outside the exercises, its welcome seen, and whether
-- its conversation is kept in the account (D-140). Step 7.4k1 saved the first two in the account
-- without adding them here, so the database turned down the whole save.
alter table public.user_preferences drop constraint user_preferences_shape;

alter table public.user_preferences add constraint user_preferences_shape check (
  jsonb_typeof(preferences) = 'object'
  and preferences - array[
    'locale', 'themeMode', 'palette', 'reactions', 'reactionEmojis', 'proactive',
    'mascotHeadset', 'mascotBowTie', 'mascotBoneCursor', 'voice', 'tutorVoice', 'speechRate',
    'readAloud', 'audioNoticeSeen', 'interruptBySpeaking', 'mascotEverywhere',
    'mascotWelcomeSeen', 'mascotHistory'
  ] = '{}'::jsonb
  and not jsonb_path_exists(
    preferences,
    '$.* ? (@.type() != "string" && @.type() != "boolean")'
  )
);
