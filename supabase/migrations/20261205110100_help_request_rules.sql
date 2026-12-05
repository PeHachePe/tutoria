-- Step 7.4h3 · The calls to the teacher are browser events, with their policy, their bounded time
-- and their limits, and the reason of a call is one of the closed list of the app
-- (`HELP_REASONS`): nothing the student writes reaches the teachers.
create or replace function public.is_browser_event(event_type public.process_event_type)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select event_type in ('paste', 'focus_lost', 'focus_gained', 'help_requested', 'help_cancelled');
$$;

alter table public.process_event
add constraint process_event_help_reason check (
  type <> 'help_requested'
  or detail ->> 'reason' in ('statement', 'failing', 'tutor', 'other')
);

-- A call moves its attempt, as saving code does: the live panel follows the attempts that moved in
-- the last hour, and a student may call from one opened another day without writing anything.
-- Before the insert, so Realtime sends the attempt first and the panel knows it when the call
-- arrives. Security definer: the student cannot write `updated_at` (column privileges); the policy
-- of the event, checked after this trigger, rolls the update back with a call it rejects.
create function public.process_event_touch_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.attempt set updated_at = now() where id = new.attempt_id;
  return new;
end;
$$;

revoke execute on function public.process_event_touch_attempt()
from public, anon, authenticated;

create trigger process_event_touch_attempt
before insert on public.process_event
for each row when (new.type in ('help_requested', 'help_cancelled'))
execute function public.process_event_touch_attempt();
