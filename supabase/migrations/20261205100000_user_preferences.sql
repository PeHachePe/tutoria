-- Step 7.4h2 · The preferences of each user, kept in their account and not only in the browser
-- (D-127): the language, the colour mode and the palette of every profile, and the reactions, the
-- proactive tutor, the mascot and the voice of the students. On another device they come with the
-- account, and on a shared computer the next user does not inherit them.
--
-- A table of its own, as the guided help (D-080): teachers read the `app_user` rows of their
-- students and the administration reads them all, and how someone likes the app is nobody else's
-- business. Only its owner reads and writes their row.

create table public.user_preferences (
  user_id uuid primary key references public.app_user (id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  -- The keys the app writes, with their types. The app ignores a value it does not know, so a new
  -- option needs no migration, but a new preference does.
  constraint user_preferences_shape check (
    jsonb_typeof(preferences) = 'object'
    and preferences - array[
      'locale', 'themeMode', 'palette', 'reactions', 'reactionEmojis', 'proactive',
      'mascotHeadset', 'mascotBowTie', 'mascotBoneCursor', 'voice', 'tutorVoice', 'speechRate',
      'readAloud', 'audioNoticeSeen', 'interruptBySpeaking'
    ] = '{}'::jsonb
    and not jsonb_path_exists(
      preferences,
      '$.* ? (@.type() != "string" && @.type() != "boolean")'
    )
  ),
  -- About 500 bytes with everything chosen: the limit only stops a client that writes anything in it
  constraint user_preferences_size check (octet_length(preferences::text) <= 2048)
);

create trigger user_preferences_updated_at
before update on public.user_preferences
for each row execute function public.set_updated_at();

-- The app saves them whole with an upsert, which writes `user_id` too: the policies keep it the
-- user's own.
grant select on public.user_preferences to authenticated;
grant insert (user_id, preferences), update (user_id, preferences)
on public.user_preferences to authenticated;

alter table public.user_preferences enable row level security;

create policy "Users read their own preferences"
on public.user_preferences for select to authenticated
using (user_id = (select auth.uid()) and public.current_app_role() is not null);

create policy "Users save their own preferences"
on public.user_preferences for insert to authenticated
with check (user_id = (select auth.uid()) and public.current_app_role() is not null);

create policy "Users change their own preferences"
on public.user_preferences for update to authenticated
using (user_id = (select auth.uid()) and public.current_app_role() is not null)
with check (user_id = (select auth.uid()));
