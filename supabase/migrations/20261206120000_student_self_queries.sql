-- Step 7.4k4 · What the mascot can tell a student of themselves (D-144, D-147): the two facts the
-- row level security keeps from them although they are theirs. Everything else the new queries of
-- the tutor read (their record, their dates, their blocks) goes through the policies as it is.
--
-- - The teacher of each group of theirs: a student cannot read the row of another user, so not the
--   name of their teacher either. Only the name, and only of the groups they are enrolled in.
-- - Their turns of the tutor in the last 24 hours, to say how many questions are left: the table
--   that counts them has no policy, only the Edge Functions read it.
--
-- Both answer only for the user signed in, an active student: nothing of anybody else.

create function public.my_group_teachers()
returns table (group_id uuid, teacher_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, u.name
  from public.enrollment e
  join public.class_group g on g.id = e.group_id
  join public.app_user u on u.id = g.teacher_id
  where e.user_id = (select auth.uid())
    and public.is_active_student((select auth.uid()));
$$;

revoke execute on function public.my_group_teachers() from public, anon;
grant execute on function public.my_group_teachers() to authenticated;

create function public.my_tutor_requests()
returns setof timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select r.received_at
  from public.student_request r
  where r.user_id = (select auth.uid())
    and r.kind = 'tutor'
    and r.received_at > now() - interval '1 day'
    and public.is_active_student((select auth.uid()))
  order by r.received_at;
$$;

revoke execute on function public.my_tutor_requests() from public, anon;
grant execute on function public.my_tutor_requests() to authenticated;
