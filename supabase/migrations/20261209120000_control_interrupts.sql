-- Step 7.4m · «Interrumpir al tutor con la tecla Control» (D-087, D-155): whether Control alone
-- silences the tutor in a call, in the account as the other settings of the voice. Without the key
-- in the list, the database would turn down the whole save of the preferences.
alter table public.user_preferences drop constraint user_preferences_shape;

alter table public.user_preferences add constraint user_preferences_shape check (
  jsonb_typeof(preferences) = 'object'
  and preferences - array[
    'locale', 'themeMode', 'palette', 'reactions', 'reactionEmojis', 'proactive',
    'mascotHeadset', 'mascotBowTie', 'mascotBoneCursor', 'voice', 'tutorVoice', 'speechRate',
    'readAloud', 'audioNoticeSeen', 'interruptBySpeaking', 'controlInterrupts', 'mascotEverywhere',
    'mascotWelcomeSeen', 'mascotHistory'
  ] = '{}'::jsonb
  and not jsonb_path_exists(
    preferences,
    '$.* ? (@.type() != "string" && @.type() != "boolean")'
  )
);
