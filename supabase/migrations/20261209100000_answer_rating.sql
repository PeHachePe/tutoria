-- Step 7.4i4 · «¿Te ha ayudado?» (D-152): under each answer of the tutor, a thumb up or down of the
-- student, kept with the interaction that it rates. It is formative data for the teacher: which
-- hints work and who the tutor is not reaching.

-- Null while the student says nothing, which is most of the time; they may also change their mind
-- or take the rating back.
alter table public.tutor_interaction add column helpful boolean;

-- The student of an attempt, and nobody else: its teachers read the answers, they never rate them.
-- `security definer` so the policy does not recurse into the policies of `attempt`.
create function public.owns_attempt(target_attempt_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.attempt
    where id = target_attempt_id
      and user_id = (select auth.uid())
      and public.current_app_role() is not null
  );
$$;

revoke execute on function public.owns_attempt(uuid) from public, anon;
grant execute on function public.owns_attempt(uuid) to authenticated;

-- Only `helpful` (column privilege, as with `attempt.current_code`): the answer itself, its level
-- and everything the server recorded stay out of reach of the client.
grant update (helpful) on public.tutor_interaction to authenticated;

-- A submitted attempt gets no more help, but it can still be rated: the student reviews it and only
-- then may see whether a hint helped.
create policy "Students say whether an answer helped them"
on public.tutor_interaction for update to authenticated
using (public.owns_attempt(attempt_id))
with check (public.owns_attempt(attempt_id));
